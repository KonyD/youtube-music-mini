package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
)

type Config struct {
	Theme           string  `json:"theme"` // dark, light, system
	BluryBackground bool    `json:"bluryBackground"`
	Volume          float32 `json:"volume"`
	Muted           bool    `json:"muted"`
}

func defaultConfig() Config {
	return Config{
		Theme:           "system",
		BluryBackground: true,
		Volume:          1,
		Muted:           false,
	}
}

func normalizeConfig(cfg Config) Config {
	switch cfg.Theme {
	case "light", "dark":
	default:
		cfg.Theme = "system"
	}
	cfg.Volume = max(0, min(1, cfg.Volume))
	return cfg
}

func configFilePath(appName string) (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("resolve user config dir: %w", err)
	}
	return filepath.Join(base, appName, "config.json"), nil
}

type ConfigStore struct {
	mu   sync.RWMutex
	path string
	data Config
}

func NewConfigStore(appName string) (*ConfigStore, error) {
	path, err := configFilePath(appName)
	if err != nil {
		return nil, err
	}

	store := &ConfigStore{
		path: path,
		data: defaultConfig(),
	}

	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return store, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read config: %w", err)
	}

	cfg := defaultConfig()
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return nil, fmt.Errorf("parse config %s: %w", path, err)
	}
	store.data = normalizeConfig(cfg)
	return store, nil
}

func (c *ConfigStore) Path() string {
	return c.path
}

func (c *ConfigStore) Get() Config {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.data
}

func (c *ConfigStore) Save(next Config) (Config, error) {
	next = normalizeConfig(next)

	raw, err := json.MarshalIndent(next, "", "  ")
	if err != nil {
		return Config{}, fmt.Errorf("marshal config: %w", err)
	}
	raw = append(raw, '\n')

	c.mu.Lock()
	defer c.mu.Unlock()

	dir := filepath.Dir(c.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Config{}, fmt.Errorf("create config dir: %w", err)
	}

	tmp, err := os.CreateTemp(dir, "config-*.tmp")
	if err != nil {
		return Config{}, fmt.Errorf("create temp config: %w", err)
	}
	tmpPath := tmp.Name()

	if _, err := tmp.Write(raw); err != nil {
		_ = tmp.Close()
		_ = os.Remove(tmpPath)
		return Config{}, fmt.Errorf("write temp config: %w", err)
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return Config{}, fmt.Errorf("close temp config: %w", err)
	}
	if err := os.Rename(tmpPath, c.path); err != nil {
		_ = os.Remove(tmpPath)
		return Config{}, fmt.Errorf("replace config: %w", err)
	}

	c.data = next
	return next, nil
}
