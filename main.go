package main

import (
	"embed"

	"log"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	musicSvc, err := NewMusicService()
	if err != nil {
		log.Fatal(err)
	}

	app := application.New(application.Options{
		Name:        "ytmusic-mini",
		Description: "download and listen music easily",
		Services: []application.Service{
			application.NewServiceWithOptions(musicSvc, application.ServiceOptions{
				Route: "/audio",
			}),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
	})

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "YT Music Mini",
		Width:            1000,
		Height:           680,
		BackgroundColour: application.NewRGB(15, 23, 42),
		URL:              "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
