package main

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/gif"
	"image/jpeg"
	"image/png"
	"io"
	"log"
	"math"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/webp" // decoder WebP
)

var _ = gif.Decode // mendaftarkan decoder GIF
var _ = png.Decode // mendaftarkan decoder PNG

var httpClient = &http.Client{Timeout: 25 * time.Second}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (a *App) supabaseOn() bool { return a.cfg.SupabaseURL != "" && a.cfg.SupabaseKey != "" }

// mediaURL: URL publik gambar (lokal bila file ada, selain itu Supabase).
func (a *App) mediaURL(folder, file string) string {
	if file == "" {
		return ""
	}
	if strings.HasPrefix(file, "http") {
		return file
	}
	local := filepath.Join(a.cfg.UploadDir, folder, filepath.Base(file))
	if _, err := os.Stat(local); err == nil {
		return a.cfg.PublicURL + "/uploads/" + folder + "/" + file
	}
	if a.cfg.SupabaseURL != "" {
		return a.cfg.SupabaseURL + "/storage/v1/object/public/" + a.cfg.SupabaseBkt + "/" + folder + "/" + file
	}
	return a.cfg.PublicURL + "/uploads/" + folder + "/" + file
}

// saveImage: validasi, perkecil (maks maxSide px), kompres JPEG, simpan lokal / Supabase.
func (a *App) saveImage(fh *multipart.FileHeader, folder string, maxSide, quality int) (string, error) {
	f, err := fh.Open()
	if err != nil {
		return "", err
	}
	defer f.Close()

	raw, err := io.ReadAll(io.LimitReader(f, 12<<20))
	if err != nil {
		return "", err
	}

	cfg, _, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 12000 || cfg.Height > 12000 {
		return "", errors.New("File harus berupa gambar yang valid.")
	}
	src, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return "", errors.New("File harus berupa gambar yang valid.")
	}

	b := src.Bounds()
	scale := math.Min(1, float64(maxSide)/float64(max(b.Dx(), b.Dy())))
	nw := max(1, int(math.Round(float64(b.Dx())*scale)))
	nh := max(1, int(math.Round(float64(b.Dy())*scale)))

	dst := image.NewRGBA(image.Rect(0, 0, nw, nh))
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src) // latar putih untuk PNG transparan
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, b, xdraw.Over, nil)

	var out bytes.Buffer
	if err := jpeg.Encode(&out, dst, &jpeg.Options{Quality: quality}); err != nil {
		return "", err
	}

	name := fmt.Sprintf("%d_%s.jpg", time.Now().Unix(), randHex(3))

	if a.supabaseOn() {
		if err := a.putSupabase(folder, name, out.Bytes()); err != nil {
			return "", err
		}
		return name, nil
	}

	dir := filepath.Join(a.cfg.UploadDir, folder)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return name, os.WriteFile(filepath.Join(dir, name), out.Bytes(), 0o644)
}

func (a *App) supabaseObject(folder, name string) string {
	return a.cfg.SupabaseURL + "/storage/v1/object/" + a.cfg.SupabaseBkt + "/" + folder + "/" + name
}

func (a *App) putSupabase(folder, name string, data []byte) error {
	return a.putSupabaseCT(folder, name, data, "image/jpeg")
}

func (a *App) putSupabaseCT(folder, name string, data []byte, contentType string) error {
	req, err := http.NewRequest(http.MethodPost, a.supabaseObject(folder, name), bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+a.cfg.SupabaseKey)
	req.Header.Set("apikey", a.cfg.SupabaseKey)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("x-upsert", "true")

	resp, err := httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf("upload Supabase gagal (%d): %s", resp.StatusCode, body)
	}
	return nil
}

// savePNGImage memvalidasi gambar, mengecilkan (maks maxSide px), dan menyimpan PNG (transparansi terjaga) untuk logo sekolah.
func (a *App) savePNGImage(fh *multipart.FileHeader, folder string, maxSide int) (string, error) {
	f, err := fh.Open()
	if err != nil {
		return "", err
	}
	defer f.Close()

	raw, err := io.ReadAll(io.LimitReader(f, 8<<20))
	if err != nil {
		return "", err
	}

	cfg, _, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 8000 || cfg.Height > 8000 {
		return "", errors.New("File harus berupa gambar yang valid.")
	}
	src, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return "", errors.New("File harus berupa gambar yang valid.")
	}

	b := src.Bounds()
	scale := math.Min(1, float64(maxSide)/float64(max(b.Dx(), b.Dy())))
	nw := max(1, int(math.Round(float64(b.Dx())*scale)))
	nh := max(1, int(math.Round(float64(b.Dy())*scale)))

	dst := image.NewNRGBA(image.Rect(0, 0, nw, nh))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, b, xdraw.Over, nil)

	var out bytes.Buffer
	if err := (&png.Encoder{CompressionLevel: png.BestCompression}).Encode(&out, dst); err != nil {
		return "", err
	}

	name := fmt.Sprintf("%d_%s.png", time.Now().Unix(), randHex(3))
	if a.supabaseOn() {
		if err := a.putSupabaseCT(folder, name, out.Bytes(), "image/png"); err != nil {
			return "", err
		}
		return name, nil
	}

	dir := filepath.Join(a.cfg.UploadDir, folder)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return name, os.WriteFile(filepath.Join(dir, name), out.Bytes(), 0o644)
}

// deleteImage menghapus file lama (dijalankan di latar belakang; kegagalan hanya dicatat).
func (a *App) deleteImage(folder, file string) {
	if file == "" || strings.HasPrefix(file, "http") {
		return
	}
	_ = os.Remove(filepath.Join(a.cfg.UploadDir, folder, filepath.Base(file)))

	if a.supabaseOn() {
		go func() {
			req, err := http.NewRequest(http.MethodDelete, a.supabaseObject(folder, file), nil)
			if err != nil {
				return
			}
			req.Header.Set("Authorization", "Bearer "+a.cfg.SupabaseKey)
			req.Header.Set("apikey", a.cfg.SupabaseKey)
			if resp, err := httpClient.Do(req); err != nil {
				log.Printf("hapus gambar Supabase: %v", err)
			} else {
				resp.Body.Close()
			}
		}()
	}
}

// imageFromForm membaca file upload opsional dari field form.
func (a *App) imageFromForm(r *http.Request, field, folder string, maxSide, quality int) (name string, uploaded bool, err error) {
	_, fh, ferr := r.FormFile(field)
	if ferr != nil {
		return "", false, nil // tidak ada file
	}
	name, err = a.saveImage(fh, folder, maxSide, quality)
	return name, err == nil, err
}

// pngFromForm membaca upload gambar opsional sebagai PNG transparan (untuk logo).
func (a *App) pngFromForm(r *http.Request, field, folder string, maxSide int) (name string, uploaded bool, err error) {
	_, fh, ferr := r.FormFile(field)
	if ferr != nil {
		return "", false, nil
	}
	name, err = a.savePNGImage(fh, folder, maxSide)
	return name, err == nil, err
}
