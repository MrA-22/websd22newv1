package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/md5"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"log"
	"net"
	"net/http"
	"runtime/debug"
	"slices"
	"strings"
	"sync"
	"time"
)

type ctxKey struct{}

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if len(h) > 7 && strings.EqualFold(h[:7], "bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// claimsOf mengambil identitas dari context (rute yang dibungkus a.auth).
func claimsOf(r *http.Request) *Claims {
	c, _ := r.Context().Value(ctxKey{}).(*Claims)
	return c
}

// optionalClaims membaca token bila ada, tanpa memaksa login.
func (a *App) optionalClaims(r *http.Request) *Claims {
	if t := bearer(r); t != "" {
		if c, valid := verifyToken(a.cfg.Secret, t); valid {
			return c
		}
	}
	return nil
}

// auth: hanya role tertentu yang boleh masuk. Pemakaian: a.auth("admin","guru")(handler)
func (a *App) auth(roles ...string) func(http.HandlerFunc) http.HandlerFunc {
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			c := a.optionalClaims(r)
			if c == nil {
				fail(w, http.StatusUnauthorized, "Sesi berakhir, silakan login kembali.")
				return
			}
			if len(roles) > 0 && !slices.Contains(roles, c.Role) {
				fail(w, http.StatusForbidden, "Anda tidak memiliki akses.")
				return
			}
			if (c.Role == "admin" || c.Role == "guru") && r.Method != http.MethodGet && r.Method != http.MethodHead && r.URL.Path != "/api/langganan/pengingat" {
				if a.langgananTerkunci(r.Context()) {
					fail(w, http.StatusPaymentRequired, "Masa aktif langganan sekolah telah berakhir. Hubungi pengelola untuk perpanjangan.")
					return
				}
			}
			next(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, c)))
		}
	}
}

// hostAuth memverifikasi permintaan dari server/aplikasi Host/Developer menggunakan header X-Host-Key.
func (a *App) hostAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if a.cfg.HostKey == "" {
			fail(w, http.StatusServiceUnavailable, "HOST_MONITOR_KEY belum dikonfigurasi di server sekolah.")
			return
		}
		key := strings.TrimSpace(r.Header.Get("X-Host-Key"))
		if key == "" || subtle.ConstantTimeCompare([]byte(key), []byte(a.cfg.HostKey)) != 1 {
			fail(w, http.StatusUnauthorized, "Kunci Host tidak valid.")
			return
		}
		next(w, r)
	}
}

// ---------------- recover ----------------

func recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("PANIC: %v\n%s", rec, debug.Stack())
				fail(w, http.StatusInternalServerError, "Terjadi kesalahan pada server.")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// ---------------- CORS ----------------

func (a *App) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			allowed := slices.Contains(a.cfg.CORSOrigins, "*") || slices.Contains(a.cfg.CORSOrigins, strings.TrimRight(origin, "/"))
			if allowed {
				if slices.Contains(a.cfg.CORSOrigins, "*") {
					w.Header().Set("Access-Control-Allow-Origin", "*")
				} else {
					w.Header().Set("Access-Control-Allow-Origin", origin)
				}
				w.Header().Add("Vary", "Origin")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept, X-Host-Key")
				w.Header().Set("Access-Control-Expose-Headers", "ETag, Content-Disposition")
				w.Header().Set("Access-Control-Max-Age", "86400") // preflight di-cache 24 jam
			}
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ---------------- gzip ----------------

type gzipWriter struct {
	http.ResponseWriter
	zw      *gzip.Writer
	started bool
}

// Header gzip harus diset SEBELUM status dikirim.
func (g *gzipWriter) WriteHeader(code int) {
	if !g.started {
		g.started = true
		if code != http.StatusNoContent && code != http.StatusNotModified {
			g.Header().Set("Content-Encoding", "gzip")
			g.Header().Del("Content-Length")
			g.zw = gzip.NewWriter(g.ResponseWriter)
		}
	}
	g.ResponseWriter.WriteHeader(code)
}

func (g *gzipWriter) Write(b []byte) (int, error) {
	if !g.started {
		g.WriteHeader(http.StatusOK)
	}
	if g.zw == nil {
		return g.ResponseWriter.Write(b)
	}
	return g.zw.Write(b)
}

func (g *gzipWriter) close() {
	if g.zw != nil {
		_ = g.zw.Close()
	}
}

func gzipMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") || strings.HasPrefix(r.URL.Path, "/uploads/") {
			next.ServeHTTP(w, r)
			return
		}
		w.Header().Add("Vary", "Accept-Encoding")
		gw := &gzipWriter{ResponseWriter: w}
		defer gw.close()
		next.ServeHTTP(gw, r)
	})
}

// ---------------- cache publik + ETag ----------------

type bufWriter struct {
	h      http.Header
	status int
	body   bytes.Buffer
}

func (b *bufWriter) Header() http.Header         { return b.h }
func (b *bufWriter) WriteHeader(status int)      { b.status = status }
func (b *bufWriter) Write(p []byte) (int, error) { return b.body.Write(p) }

// publicCache menambah Cache-Control + ETag pada GET publik (304 bila tidak berubah).
// Permintaan yang membawa token tidak pernah di-cache publik.
func publicCache(seconds int, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		bw := &bufWriter{h: http.Header{}, status: http.StatusOK}
		next(bw, r)

		for k, v := range bw.h {
			w.Header()[k] = v
		}
		w.Header().Set("Vary", "Authorization, Origin")

		if bw.status == http.StatusOK && r.Method == http.MethodGet {
			if r.Header.Get("Authorization") != "" {
				w.Header().Set("Cache-Control", "private, no-store")
			} else {
				sum := md5.Sum(bw.body.Bytes())
				etag := `"` + hex.EncodeToString(sum[:]) + `"`
				w.Header().Set("ETag", etag)
				w.Header().Set("Cache-Control", fmt.Sprintf("public, max-age=%d, stale-while-revalidate=%d", seconds, seconds*5))
				if strings.TrimSpace(r.Header.Get("If-None-Match")) == etag {
					w.WriteHeader(http.StatusNotModified)
					return
				}
			}
		}

		w.WriteHeader(bw.status)
		_, _ = w.Write(bw.body.Bytes())
	}
}

// ---------------- pembatas login ----------------

type limiter struct {
	mu   sync.Mutex
	hits map[string][]time.Time
	max  int
	win  time.Duration
}

func newLimiter(max int, win time.Duration) *limiter {
	return &limiter{hits: map[string][]time.Time{}, max: max, win: win}
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	recent := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if now.Sub(t) < l.win {
			recent = append(recent, t)
		}
	}
	if len(recent) >= l.max {
		l.hits[key] = recent
		return false
	}
	l.hits[key] = append(recent, now)

	if len(l.hits) > 5000 { // bersihkan kunci lama agar memori tidak membengkak
		for k, v := range l.hits {
			if len(v) == 0 || now.Sub(v[len(v)-1]) > l.win {
				delete(l.hits, k)
			}
		}
	}
	return true
}

func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		return strings.TrimSpace(strings.Split(xff, ",")[0])
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (l *limiter) wrap(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !l.allow(clientIP(r)) {
			w.Header().Set("Retry-After", "60")
			fail(w, http.StatusTooManyRequests, "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.")
			return
		}
		next(w, r)
	}
}

// ---------------- penguncian akun setelah banyak login gagal ----------------

type lockEntry struct {
	fails int
	first time.Time
	until time.Time
}

// lockout: setelah `max` kegagalan dalam `window`, kunci (username+IP) selama `lockFor`.
type lockout struct {
	mu      sync.Mutex
	m       map[string]*lockEntry
	max     int
	window  time.Duration
	lockFor time.Duration
}

func newLockout(max int, window, lockFor time.Duration) *lockout {
	return &lockout{m: map[string]*lockEntry{}, max: max, window: window, lockFor: lockFor}
}

// sisa mengembalikan sisa waktu kunci (0 bila tidak terkunci).
func (l *lockout) sisa(key string) time.Duration {
	l.mu.Lock()
	defer l.mu.Unlock()
	if e, found := l.m[key]; found && time.Now().Before(e.until) {
		return time.Until(e.until)
	}
	return 0
}

func (l *lockout) gagal(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	e, found := l.m[key]
	if !found || now.Sub(e.first) > l.window {
		e = &lockEntry{first: now}
		l.m[key] = e
	}
	e.fails++
	if e.fails >= l.max {
		e.until = now.Add(l.lockFor)
		e.fails = 0
		e.first = now
	}
	if len(l.m) > 5000 {
		for k, v := range l.m {
			if now.After(v.until) && now.Sub(v.first) > l.window {
				delete(l.m, k)
			}
		}
	}
}

func (l *lockout) reset(key string) {
	l.mu.Lock()
	delete(l.m, key)
	l.mu.Unlock()
}
