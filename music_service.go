package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

type streamInfo struct {
	URL       string
	Headers   map[string]string
	ExpiresAt time.Time
}

type streamCall struct {
	done chan struct{}
	info streamInfo
	err  error
}

var streamHTTPClient = &http.Client{
	Transport: &http.Transport{
		ResponseHeaderTimeout: 15 * time.Second,
	},
}

type Track struct {
	ID        string  `json:"id"`
	Title     string  `json:"title"`
	Artist    string  `json:"artist"`
	Duration  float64 `json:"duration"`
	Thumbnail string  `json:"thumbnail"`
}

type LocalTrack struct {
	Name  string `json:"name"`
	Title string `json:"title"`
	URL   string `json:"url"`
}

type DownloadProgress struct {
	VideoID string  `json:"videoId"`
	Percent float64 `json:"percent"`
	Status  string  `json:"status"` // "downloading" | "done" | "error"
	Error   string  `json:"error,omitempty"`
}

var (
	videoIDRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{11}$`)
	percentRe = regexp.MustCompile(`(\d+(?:\.\d+)?)%`)
	idTagRe   = regexp.MustCompile(`\s*\[[a-zA-Z0-9_-]{11}\]$`)
)

type MusicService struct {
	app            *application.App
	dir            string
	mu             sync.Mutex
	downloads      map[string]DownloadProgress
	depsMu         sync.RWMutex
	depsState      DepsState
	ytDlpPath      string
	ffmpegPath     string
	streamMu       sync.Mutex
	streamCache    map[string]streamInfo
	streamInflight map[string]*streamCall
	cfg            *ConfigStore
}

var streamChunkSize int64 = 2 << 20 // 2 MB per chunk

func NewMusicService() (*MusicService, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	dir := filepath.Join(home, "Music", "ytmusic-mini")
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}

	cfg, err := NewConfigStore("yt-music-mini")
	if err != nil {
		return nil, err
	}

	return &MusicService{dir: dir, downloads: make(map[string]DownloadProgress), streamCache: make(map[string]streamInfo), streamInflight: make(map[string]*streamCall), cfg: cfg}, nil
}

func (s *MusicService) GetConfig() Config {
	return s.cfg.Get()
}

func (s *MusicService) SaveConfig(next Config) (Config, error) {
	return s.cfg.Save(next)
}

func (s *MusicService) GetDownloads() []DownloadProgress {
	s.mu.Lock()
	defer s.mu.Unlock()

	list := make([]DownloadProgress, 0, len(s.downloads))
	for _, d := range s.downloads {
		list = append(list, d)
	}
	return list
}

func (s *MusicService) OpenDownloadsFolder() error {
	if err := os.MkdirAll(s.dir, 0755); err != nil {
		return err
	}

	absPath, err := filepath.Abs(s.dir)
	if err != nil {
		return err
	}

	var cmd *exec.Cmd

	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("explorer", absPath)
	case "darwin":
		cmd = exec.Command("open", absPath)
	case "linux":
		cmd = exec.Command("xdg-open", absPath)
	default:
		return fmt.Errorf("unsupported platform: %s", runtime.GOOS)
	}

	return cmd.Start()
}

func (s *MusicService) ServiceStartup(ctx context.Context, options application.ServiceOptions) error {
	s.app = application.Get()
	go s.setupDependencies(ctx)
	return nil
}

func (s *MusicService) setupDependencies(ctx context.Context) {
	ytPath, ffPath, binDir, err := EnsureDependencies(ctx, func(st DepsState) {
		s.depsMu.Lock()
		s.depsState = st
		s.depsMu.Unlock()
		if s.app != nil {
			s.app.Event.Emit("deps:status", st)
		}
	})
	if err != nil {
		st := DepsState{
			Ready:   false,
			Stage:   "error",
			Message: "Failed to install dependencies",
			Error:   err.Error(),
			BinDir:  binDir,
		}
		s.depsMu.Lock()
		s.depsState = st
		s.depsMu.Unlock()
		if s.app != nil {
			s.app.Event.Emit("deps:status", st)
		}
		return
	}

	s.depsMu.Lock()
	s.ytDlpPath = ytPath
	s.ffmpegPath = ffPath
	s.depsMu.Unlock()
}

func (s *MusicService) GetDepsStatus() DepsState {
	s.depsMu.RLock()
	defer s.depsMu.RUnlock()
	return s.depsState
}

func (s *MusicService) RetryDependencies() {
	go s.setupDependencies(context.Background())
}

func (s *MusicService) toolPaths() (ytDlp, ffmpegDir string, err error) {
	s.depsMu.RLock()
	defer s.depsMu.RUnlock()
	if !s.depsState.Ready || s.ytDlpPath == "" || s.ffmpegPath == "" {
		return "", "", errors.New("yt-dlp and ffmpeg are still installing")
	}
	return s.ytDlpPath, filepath.Dir(s.ffmpegPath), nil
}

func (s *MusicService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	rel := strings.TrimPrefix(r.URL.Path, "/audio")
	rel = strings.TrimPrefix(rel, "/")

	if strings.HasPrefix(rel, "stream/") {
		videoID := strings.TrimPrefix(rel, "stream/")
		s.serveStream(w, r, videoID)
		return
	}

	name := filepath.Base(rel)
	if name == "." || name == "/" || name == "" {
		http.NotFound(w, r)
		return
	}

	absDir, err := filepath.Abs(s.dir)
	if err != nil {
		http.Error(w, "invalid library dir", http.StatusInternalServerError)
		return
	}
	target := filepath.Join(absDir, name)
	if !strings.HasPrefix(target, absDir+string(filepath.Separator)) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}

	http.ServeFile(w, r, target)
}

func (s *MusicService) serveStream(w http.ResponseWriter, r *http.Request, videoID string) {
	if !videoIDRe.MatchString(videoID) {
		http.Error(w, "invalid video ID", http.StatusBadRequest)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}

	for attempt := 0; attempt < 2; attempt++ {
		info, err := s.resolveStream(videoID, attempt == 1)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}

		req, err := http.NewRequestWithContext(r.Context(), r.Method, info.URL, nil)
		if err != nil {
			http.Error(w, "invalid upstream stream URL", http.StatusBadGateway)
			return
		}

		for k, v := range info.Headers {
			switch strings.ToLower(k) {
			case "host", "range", "accept-encoding", "connection":
				continue
			default:
				req.Header.Set(k, v)
			}
		}
		if rangeHeader := r.Header.Get("Range"); rangeHeader != "" {
			if r.Method == http.MethodGet {
				rangeHeader = clampRangeHeader(rangeHeader, streamChunkSize)
			}
			req.Header.Set("Range", rangeHeader)
		}

		resp, err := streamHTTPClient.Do(req)
		if err != nil {
			if r.Context().Err() != nil {
				return // client sought or switched tracks
			}
			http.Error(w, fmt.Sprintf("stream fetch failed: %v", err), http.StatusBadGateway)
			return
		}

		// Re-resolve once if the signed CDN URL expired
		if (resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusGone) && attempt == 0 {
			resp.Body.Close()
			continue
		}

		for _, hdr := range []string{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"} {
			if v := resp.Header.Get(hdr); v != "" {
				w.Header().Set(hdr, v)
			}
		}
		w.WriteHeader(resp.StatusCode)

		if r.Method == http.MethodGet {
			flusher, _ := w.(http.Flusher)
			buf := make([]byte, 32*1024)
			for {
				n, readErr := resp.Body.Read(buf)
				if n > 0 {
					if _, writeErr := w.Write(buf[:n]); writeErr != nil {
						return
					}
					if flusher != nil {
						flusher.Flush()
					}
				}
				if readErr != nil {
					return
				}
			}
		}
		resp.Body.Close()
		return
	}
}

func (s *MusicService) resolveStream(videoID string, forceRefresh bool) (streamInfo, error) {
	s.streamMu.Lock()
	if !forceRefresh {
		if cached, ok := s.streamCache[videoID]; ok && time.Now().Before(cached.ExpiresAt) {
			s.streamMu.Unlock()
			return cached, nil
		}
	} else {
		delete(s.streamCache, videoID)
	}

	if call, ok := s.streamInflight[videoID]; ok {
		s.streamMu.Unlock()
		<-call.done
		return call.info, call.err
	}

	call := &streamCall{done: make(chan struct{})}
	s.streamInflight[videoID] = call
	s.streamMu.Unlock()

	defer func() {
		s.streamMu.Lock()
		if call.err == nil {
			s.streamCache[videoID] = call.info
		}
		delete(s.streamInflight, videoID)
		close(call.done)
		s.streamMu.Unlock()
	}()

	ytDlp, _, err := s.toolPaths()
	if err != nil {
		call.err = err
		return streamInfo{}, err
	}

	// Independent timeout so a canceled browser probe doesn't abort shared resolution
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	cmd := exec.CommandContext(
		ctx,
		ytDlp,
		"--no-playlist",
		"--no-warnings",
		"--dump-single-json",
		"-f", "bestaudio[ext=m4a]/bestaudio",
		"https://music.youtube.com/watch?v="+videoID,
	)
	hideConsole(cmd)

	var stdoutBuf, stderrBuf bytes.Buffer
	cmd.Stdout = &stdoutBuf
	cmd.Stderr = &stderrBuf

	if err := cmd.Run(); err != nil {
		call.err = errors.New(extractErrorLine(stderrBuf.String(), err))
		return streamInfo{}, call.err
	}

	var payload struct {
		URL         string            `json:"url"`
		HTTPHeaders map[string]string `json:"http_headers"`
	}
	if err := json.Unmarshal(stdoutBuf.Bytes(), &payload); err != nil {
		call.err = fmt.Errorf("failed to parse stream JSON: %w", err)
		return streamInfo{}, call.err
	}
	if payload.URL == "" {
		call.err = errors.New("yt-dlp did not return a stream URL")
		return streamInfo{}, call.err
	}

	info := streamInfo{
		URL:       payload.URL,
		Headers:   payload.HTTPHeaders,
		ExpiresAt: parseStreamExpiry(payload.URL),
	}
	call.info = info
	return info, nil
}

func clampRangeHeader(raw string, maxChunk int64) string {
	if raw == "" || !strings.HasPrefix(raw, "bytes=") {
		return raw
	}
	spec := strings.TrimPrefix(raw, "bytes=")
	// leave multi-range requests alone
	if strings.Contains(spec, ",") {
		return raw
	}

	startStr, endStr, ok := strings.Cut(spec, "-")
	if !ok {
		return raw
	}
	startStr = strings.TrimSpace(startStr)
	endStr = strings.TrimSpace(endStr)

	if startStr == "" {
		return raw
	}

	start, err := strconv.ParseInt(startStr, 10, 64)
	if err != nil || start < 0 {
		return raw
	}

	maxEnd := start + maxChunk - 1
	if endStr == "" {
		return fmt.Sprintf("bytes=%d-%d", start, maxEnd)
	}

	end, err := strconv.ParseInt(endStr, 10, 64)
	if err != nil || end < start {
		return raw
	}
	if end > maxEnd {
		end = maxEnd
	}

	return fmt.Sprintf("bytes=%d-%d", start, end)
}

func parseStreamExpiry(rawURL string) time.Time {
	u, err := url.Parse(rawURL)
	if err == nil {
		if expStr := u.Query().Get("expire"); expStr != "" {
			if expSec, err := strconv.ParseInt(expStr, 10, 64); err == nil {
				exp := time.Unix(expSec, 0).Add(-2 * time.Minute)
				if exp.After(time.Now()) {
					return exp
				}
			}
		}
	}
	return time.Now().Add(30 * time.Minute)
}

func (s *MusicService) Search(query string) ([]Track, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return []Track{}, nil
	}

	ytDlp, _, err := s.toolPaths()
	if err != nil {
		return nil, err
	}

	cmd := exec.Command(
		ytDlp,
		"--flat-playlist",
		"--dump-json",
		"--no-warnings",
		fmt.Sprintf("ytsearch15:%s", query),
	)
	hideConsole(cmd)
	out, err := cmd.Output()
	if err != nil {
		return nil, fmt.Errorf("yt-dlp search failed: %w", err)
	}

	type rawItem struct {
		ID         string  `json:"id"`
		Title      string  `json:"title"`
		Channel    string  `json:"channel"`
		Uploader   string  `json:"uploader"`
		Duration   float64 `json:"duration"`
		Thumbnails []struct {
			URL string `json:"url"`
		} `json:"thumbnails"`
	}

	var tracks []Track
	scanner := bufio.NewScanner(strings.NewReader(string(out)))
	scanner.Buffer(make([]byte, 0, 64*1024), 2*1024*1024)

	for scanner.Scan() {
		var item rawItem
		if err := json.Unmarshal(scanner.Bytes(), &item); err != nil || item.ID == "" {
			continue
		}
		artist := item.Channel
		if artist == "" {
			artist = item.Uploader
		}
		thumb := fmt.Sprintf("https://i.ytimg.com/vi/%s/hqdefault.jpg", item.ID)
		if len(item.Thumbnails) > 0 {
			thumb = item.Thumbnails[len(item.Thumbnails)-1].URL
		}
		tracks = append(tracks, Track{
			ID:        item.ID,
			Title:     item.Title,
			Artist:    artist,
			Duration:  item.Duration,
			Thumbnail: thumb,
		})
	}
	return tracks, scanner.Err()
}

func (s *MusicService) Download(videoID string) error {
	if !videoIDRe.MatchString(videoID) {
		return errors.New("invalid video ID")
	}

	ytDlp, ffmpegDir, err := s.toolPaths()
	if err != nil {
		return err
	}

	s.mu.Lock()
	if cur, ok := s.downloads[videoID]; ok && cur.Status == "downloading" {
		s.mu.Unlock()
		return nil
	}
	s.downloads[videoID] = DownloadProgress{
		VideoID: videoID,
		Percent: 0,
		Status:  "downloading",
	}
	s.mu.Unlock()

	// Immediately update UI so the button locks on the first click
	s.emitProgress(videoID, 0, "downloading", "")

	go func() {
		defer func() {
			s.mu.Lock()
			if cur, ok := s.downloads[videoID]; ok && cur.Status == "downloading" {
				s.downloads[videoID] = DownloadProgress{
					VideoID: videoID,
					Percent: 0,
					Status:  "error",
					Error:   "download stopped unexpectedly",
				}
			}
			s.mu.Unlock()
		}()

		outTmpl := filepath.Join(s.dir, "%(title)s [%(id)s].%(ext)s")
		cmd := exec.Command(
			ytDlp,
			"--ffmpeg-location", ffmpegDir,
			"--no-playlist",
			"-x",
			"--audio-format", "mp3",
			"--embed-thumbnail",
			"--embed-metadata",
			"--newline",
			"-o", outTmpl,
			"https://music.youtube.com/watch?v="+videoID,
		)
		hideConsole(cmd)

		var stderrBuf bytes.Buffer
		cmd.Stderr = &stderrBuf

		stdout, err := cmd.StdoutPipe()
		if err != nil {
			s.emitProgress(videoID, 0, "error", extractErrorLine(stderrBuf.String(), err))
			return
		}
		if err := cmd.Start(); err != nil {
			s.emitProgress(videoID, 0, "error", extractErrorLine(stderrBuf.String(), err))
			return
		}

		scanner := bufio.NewScanner(stdout)
		for scanner.Scan() {
			line := scanner.Text()
			if strings.Contains(line, "[download]") {
				if m := percentRe.FindStringSubmatch(line); len(m) == 2 {
					if pct, err := strconv.ParseFloat(m[1], 64); err == nil {
						s.emitProgress(videoID, pct, "downloading", "")
					}
				}
			}
		}

		if err := cmd.Wait(); err != nil {
			s.emitProgress(videoID, 0, "error", extractErrorLine(stderrBuf.String(), err))
			return
		}
		s.emitProgress(videoID, 100, "done", "")
	}()

	return nil
}

func extractErrorLine(stderr string, fallback error) string {
	lines := strings.Split(strings.TrimSpace(stderr), "\n")

	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if strings.HasPrefix(line, "ERROR:") {
			return line
		}
	}

	for i := len(lines) - 1; i >= 0; i-- {
		if line := strings.TrimSpace(lines[i]); line != "" {
			return line
		}
	}

	return fallback.Error()
}

func (s *MusicService) ListLibrary() ([]LocalTrack, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	entries, err := os.ReadDir(s.dir)
	if err != nil {
		return nil, err
	}

	var list []LocalTrack
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		ext := strings.ToLower(filepath.Ext(name))
		switch ext {
		case ".mp3", ".m4a", ".opus", ".ogg", ".wav", ".flac":
			base := strings.TrimSuffix(name, ext)
			title := idTagRe.ReplaceAllString(base, "")
			list = append(list, LocalTrack{
				Name:  name,
				Title: title,
				URL:   "/audio/" + url.PathEscape(name),
			})
		}
	}
	return list, nil
}

var localFileIDRe = regexp.MustCompile(`\[([a-zA-Z0-9_-]{11})\]\.[^.]+$`)

func (s *MusicService) DeleteFromLibrary(fileName string) error {
	name := filepath.Base(fileName)
	if name == "." || name == "/" || name == "" {
		return errors.New("invalid file name")
	}

	absDir, err := filepath.Abs(s.dir)
	if err != nil {
		return fmt.Errorf("invalid library dir: %w", err)
	}

	target := filepath.Join(absDir, name)
	if !strings.HasPrefix(target, absDir+string(filepath.Separator)) {
		return errors.New("forbidden path")
	}

	var videoID string
	if m := localFileIDRe.FindStringSubmatch(name); len(m) == 2 {
		videoID = m[1]
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if videoID != "" {
		if cur, ok := s.downloads[videoID]; ok && cur.Status == "downloading" {
			return errors.New("cannot delete while download is in progress")
		}
	}

	// Short retry handles brief file locks after <audio> stops on Windows
	for attempt := 0; attempt < 3; attempt++ {
		err = os.Remove(target)
		if err == nil || errors.Is(err, os.ErrNotExist) {
			break
		}
		time.Sleep(150 * time.Millisecond)
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("failed to delete file: %w", err)
	}

	// Clean up extracted cover art if present (non-fatal)
	coverPath := filepath.Join(absDir, ".covers", name+".jpg")
	_ = os.Remove(coverPath)

	// Clear download state so SearchResults reverts from "Saved" to "Download"
	if videoID != "" {
		delete(s.downloads, videoID)
	}

	return nil
}

func (s *MusicService) emitProgress(id string, pct float64, status, errMsg string) {
	progress := DownloadProgress{
		VideoID: id,
		Percent: pct,
		Status:  status,
		Error:   errMsg,
	}

	s.mu.Lock()
	s.downloads[id] = progress
	s.mu.Unlock()
	if s.app == nil {
		return
	}
	s.app.Event.Emit("download:progress", progress)
}
