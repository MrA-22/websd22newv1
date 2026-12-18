package main

import (
	"bytes"
	"encoding/json"
	"log"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// M = objek JSON bebas.
type M map[string]any

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeRaw(w http.ResponseWriter, status int, b []byte) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(b)
}

func ok(w http.ResponseWriter, message string, extra M) {
	out := M{"status": "success", "message": message}
	for k, v := range extra {
		out[k] = v
	}
	writeJSON(w, http.StatusOK, out)
}

func created(w http.ResponseWriter, message string, extra M) {
	out := M{"status": "success", "message": message}
	for k, v := range extra {
		out[k] = v
	}
	writeJSON(w, http.StatusCreated, out)
}

func fail(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, M{"status": "error", "message": message})
}

func serverError(w http.ResponseWriter, err error) {
	log.Printf("ERROR: %v", err)
	if sw, ok := w.(*statusWriter); ok {
		sw.err = err.Error() // dicatat oleh pantauGalat untuk halaman Status Sistem
	}
	fail(w, http.StatusInternalServerError, "Terjadi kesalahan pada server.")
}

func decodeJSON(r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(nil, r.Body, 1<<20)
	return json.NewDecoder(r.Body).Decode(dst)
}

// ---------------- validasi ----------------

type validator struct {
	first string
	errs  map[string][]string
}

func newValidator() *validator { return &validator{errs: map[string][]string{}} }

func (v *validator) add(field, msg string) {
	if v.first == "" {
		v.first = msg
	}
	v.errs[field] = append(v.errs[field], msg)
}

func (v *validator) required(field, label, val string) string {
	val = strings.TrimSpace(val)
	if val == "" {
		v.add(field, label+" wajib diisi.")
	}
	return val
}

func (v *validator) max(field, label, val string, n int) {
	if utf8.RuneCountInString(val) > n {
		v.add(field, label+" maksimal "+itoa(n)+" karakter.")
	}
}

func (v *validator) date(field, label, val string) {
	if val == "" {
		return
	}
	if _, err := time.Parse("2006-01-02", val); err != nil {
		v.add(field, label+" bukan tanggal yang valid.")
	}
}

func (v *validator) email(field, label, val string) {
	if val != "" && !emailRe.MatchString(val) {
		v.add(field, label+" bukan email yang valid.")
	}
}

func (v *validator) bad() bool { return v.first != "" }

func (v *validator) respond(w http.ResponseWriter) {
	writeJSON(w, http.StatusUnprocessableEntity, M{"status": "error", "message": v.first, "errors": v.errs})
}

var emailRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
var tagRe = regexp.MustCompile(`<[^>]*>`)

func itoa(n int) string {
	b, _ := json.Marshal(n)
	return string(b)
}

func stripTags(s string) string { return strings.TrimSpace(tagRe.ReplaceAllString(s, "")) }

func truncateRunes(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:n])) + "…"
}

// ---------------- cache TTL di memori ----------------

type cacheEntry struct {
	data []byte
	exp  time.Time
}

type call struct {
	wg   sync.WaitGroup
	data []byte
	err  error
}

type Cache struct {
	mu       sync.RWMutex
	m        map[string]cacheEntry
	inflight map[string]*call
}

func newCache() *Cache {
	return &Cache{m: map[string]cacheEntry{}, inflight: map[string]*call{}}
}

// Remember mengembalikan JSON ter-cache. Beberapa request bersamaan untuk kunci yang sama
// hanya memicu satu query ke database (anti "cache stampede").
func (c *Cache) Remember(key string, ttl time.Duration, build func() (any, error)) ([]byte, error) {
	c.mu.RLock()
	e, found := c.m[key]
	c.mu.RUnlock()
	if found && time.Now().Before(e.exp) {
		return e.data, nil
	}

	c.mu.Lock()
	if cl, running := c.inflight[key]; running {
		c.mu.Unlock()
		cl.wg.Wait()
		return cl.data, cl.err
	}
	cl := &call{}
	cl.wg.Add(1)
	c.inflight[key] = cl
	c.mu.Unlock()

	v, err := build()
	if err == nil {
		var buf bytes.Buffer
		enc := json.NewEncoder(&buf)
		if err = enc.Encode(v); err == nil {
			cl.data = buf.Bytes()
		}
	}
	cl.err = err

	c.mu.Lock()
	if err == nil {
		c.m[key] = cacheEntry{data: cl.data, exp: time.Now().Add(ttl)}
	}
	delete(c.inflight, key)
	c.mu.Unlock()
	cl.wg.Done()

	return cl.data, cl.err
}

var cacheGroups = map[string][]string{
	"identitas": {"identitas", "beranda"},
	"latar":     {"latar", "beranda"},
	"artikel":   {"artikel", "beranda", "dashboard"},
	"guru":      {"guru:public", "guru:full", "beranda", "dashboard", "kelas"},
	"siswa":     {"beranda", "dashboard", "kelas"},
	"kelas":     {"kelas", "beranda", "dashboard"},
	"mapel":     {"mapel", "dashboard", "beranda"},
	"jadwal":    {"jadwal"},
	"ekskul":    {"ekskul", "dashboard"},
	"dokumen":   {"dokumen", "dashboard"},
}

// Flush menghapus cache kelompok data yang berubah.
func (c *Cache) Flush(groups ...string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, g := range groups {
		keys, known := cacheGroups[g]
		if !known {
			keys = []string{g}
		}
		for _, k := range keys {
			delete(c.m, k)
		}
	}
}
