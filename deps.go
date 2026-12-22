package main

import (
	"archive/zip"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

type DepsState struct {
	Ready   bool   `json:"ready"`
	Stage   string `json:"stage"`   // "checking" | "downloading" | "extracting" | "ready" | "error"
	Target  string `json:"target"`  // "yt-dlp" | "ffmpeg" | ""
	Percent int    `json:"percent"` // 0-100, or -1 if Content-Length is unknown
	Message string `json:"message"`
	Error   string `json:"error,omitempty"`
	YtDlp   string `json:"ytDlpPath,omitempty"`
	FFmpeg  string `json:"ffmpegPath,omitempty"`
	BinDir  string `json:"binDir,omitempty"`
}

func appBinDir() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(cfgDir, "ytmusic-mini", "bin")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return dir, nil
}

func exeName(base string) string {
	if runtime.GOOS == "windows" {
		return base + ".exe"
	}
	return base
}

// findBinary checks system PATH first, then the app-local bin folder.
func findBinary(base, binDir string) string {
	if p, err := exec.LookPath(base); err == nil {
		return p
	}
	local := filepath.Join(binDir, exeName(base))
	if info, err := os.Stat(local); err == nil && !info.IsDir() {
		return local
	}
	return ""
}

func EnsureDependencies(ctx context.Context, emit func(DepsState)) (ytDlpPath, ffmpegPath, binDir string, err error) {
	binDir, err = appBinDir()
	if err != nil {
		return "", "", "", err
	}

	emit(DepsState{Stage: "checking", Message: "Checking yt-dlp and ffmpeg...", BinDir: binDir})

	ytDlpPath = findBinary("yt-dlp", binDir)
	ffmpegPath = findBinary("ffmpeg", binDir)

	if ytDlpPath == "" {
		url, err := ytDlpDownloadURL()
		if err != nil {
			return "", "", binDir, err
		}
		dest := filepath.Join(binDir, exeName("yt-dlp"))
		if err := downloadFile(ctx, url, dest, func(pct int) {
			emit(DepsState{
				Stage:   "downloading",
				Target:  "yt-dlp",
				Percent: pct,
				Message: "Downloading yt-dlp...",
				BinDir:  binDir,
			})
		}); err != nil {
			return "", "", binDir, fmt.Errorf("yt-dlp install failed: %w", err)
		}
		if runtime.GOOS != "windows" {
			_ = os.Chmod(dest, 0o755)
		}
		ytDlpPath = dest
	}

	if ffmpegPath == "" {
		dest, err := installFFmpeg(ctx, binDir, func(stage string, pct int, msg string) {
			emit(DepsState{
				Stage:   stage,
				Target:  "ffmpeg",
				Percent: pct,
				Message: msg,
				BinDir:  binDir,
			})
		})
		if err != nil {
			return ytDlpPath, "", binDir, fmt.Errorf("ffmpeg install failed: %w", err)
		}
		ffmpegPath = dest
	}

	emit(DepsState{
		Ready:   true,
		Stage:   "ready",
		Percent: 100,
		Message: "Ready",
		YtDlp:   ytDlpPath,
		FFmpeg:  ffmpegPath,
		BinDir:  binDir,
	})
	return ytDlpPath, ffmpegPath, binDir, nil
}

func ytDlpDownloadURL() (string, error) {
	const base = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/"
	switch runtime.GOOS {
	case "windows":
		if runtime.GOARCH == "arm64" {
			return base + "yt-dlp_arm64.exe", nil
		}
		return base + "yt-dlp.exe", nil
	case "linux":
		if runtime.GOARCH == "amd64" {
			// Standalone binary (no system Python required)
			return base + "yt-dlp_linux", nil
		}
		return base + "yt-dlp", nil
	case "darwin":
		return base + "yt-dlp_macos", nil
	default:
		return "", fmt.Errorf("unsupported OS for automatic yt-dlp download: %s/%s", runtime.GOOS, runtime.GOARCH)
	}
}

func installFFmpeg(ctx context.Context, binDir string, report func(stage string, pct int, msg string)) (string, error) {
	var archiveURL, ext string
	switch {
	case runtime.GOOS == "windows" && runtime.GOARCH == "amd64":
		archiveURL = "https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip"
		ext = ".zip"
	case runtime.GOOS == "linux" && runtime.GOARCH == "amd64":
		archiveURL = "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz"
		ext = ".tar.xz"
	case runtime.GOOS == "darwin":
		if brew, err := exec.LookPath("brew"); err == nil {
			report("downloading", -1, "Installing ffmpeg via Homebrew...")
			cmd := exec.CommandContext(ctx, brew, "install", "ffmpeg")
			if out, err := cmd.CombinedOutput(); err != nil {
				return "", fmt.Errorf("brew install ffmpeg failed: %w (%s)", err, string(out))
			}
			if p, err := exec.LookPath("ffmpeg"); err == nil {
				return p, nil
			}
		}
		return "", errors.New("ffmpeg not found; on macOS install it with: brew install ffmpeg")
	default:
		return "", fmt.Errorf("unsupported OS/arch for automatic ffmpeg download: %s/%s", runtime.GOOS, runtime.GOARCH)
	}

	tmpDir, err := os.MkdirTemp("", "ytmusic-ffmpeg-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(tmpDir)

	archivePath := filepath.Join(tmpDir, "ffmpeg"+ext)
	if err := downloadFile(ctx, archiveURL, archivePath, func(pct int) {
		report("downloading", pct, "Downloading ffmpeg...")
	}); err != nil {
		return "", err
	}

	report("extracting", -1, "Extracting ffmpeg...")
	extractDir := filepath.Join(tmpDir, "out")
	if err := os.MkdirAll(extractDir, 0o755); err != nil {
		return "", err
	}

	if ext == ".zip" {
		if err := extractZip(archivePath, extractDir); err != nil {
			return "", err
		}
	} else {
		cmd := exec.CommandContext(ctx, "tar", "-xJf", archivePath, "-C", extractDir)
		if out, err := cmd.CombinedOutput(); err != nil {
			return "", fmt.Errorf("tar extract failed: %w (%s)", err, string(out))
		}
	}

	// Copy both ffmpeg and ffprobe out of the nested archive folder into binDir
	want := map[string]bool{
		exeName("ffmpeg"):  true,
		exeName("ffprobe"): true,
	}
	var installedFFmpeg string
	err = filepath.WalkDir(extractDir, func(path string, d os.DirEntry, walkErr error) error {
		if walkErr != nil || d.IsDir() {
			return walkErr
		}
		name := d.Name()
		if !want[name] {
			return nil
		}
		dst := filepath.Join(binDir, name)
		if err := copyFile(path, dst, 0o755); err != nil {
			return err
		}
		if name == exeName("ffmpeg") {
			installedFFmpeg = dst
		}
		delete(want, name)
		return nil
	})
	if err != nil {
		return "", err
	}
	if installedFFmpeg == "" {
		return "", errors.New("ffmpeg executable not found inside downloaded archive")
	}
	return installedFFmpeg, nil
}

func downloadFile(ctx context.Context, url, dest string, onProgress func(int)) error {
	client := &http.Client{Timeout: 10 * time.Minute}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "ytmusic-mini")

	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d from %s", resp.StatusCode, url)
	}

	tmp := dest + ".tmp"
	out, err := os.Create(tmp)
	if err != nil {
		return err
	}

	var written int64
	lastPct := -2
	buf := make([]byte, 32*1024)
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, wErr := out.Write(buf[:n]); wErr != nil {
				out.Close()
				os.Remove(tmp)
				return wErr
			}
			written += int64(n)
			if resp.ContentLength > 0 {
				pct := int(float64(written) * 100 / float64(resp.ContentLength))
				if pct != lastPct {
					lastPct = pct
					onProgress(pct)
				}
			} else if lastPct != -1 {
				lastPct = -1
				onProgress(-1)
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			out.Close()
			os.Remove(tmp)
			return readErr
		}
	}

	if err := out.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, dest)
}

func extractZip(src, dstDir string) error {
	r, err := zip.OpenReader(src)
	if err != nil {
		return err
	}
	defer r.Close()

	cleanDst := filepath.Clean(dstDir) + string(filepath.Separator)
	for _, f := range r.File {
		target := filepath.Join(dstDir, f.Name)
		if !strings.HasPrefix(filepath.Clean(target)+string(filepath.Separator), cleanDst) &&
			filepath.Clean(target) != filepath.Clean(dstDir) {
			return fmt.Errorf("illegal zip path: %s", f.Name)
		}
		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(target, 0o755); err != nil {
				return err
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		in, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.OpenFile(target, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, f.Mode())
		if err != nil {
			in.Close()
			return err
		}
		_, copyErr := io.Copy(out, in)
		in.Close()
		out.Close()
		if copyErr != nil {
			return copyErr
		}
	}
	return nil
}

func copyFile(src, dst string, mode os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	tmp := dst + ".tmp"
	out, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, mode)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(tmp)
		return err
	}
	if err := out.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, dst)
}
