package main

import (
	"net/url"
	"os"
	"strconv"
	"strings"
)

// Config dibaca dari environment. Nama variabel DB_* sama dengan versi Laravel,
// jadi pengaturan di Render tidak perlu diubah.
type Config struct {
	Port         string
	DatabaseURL  string
	Secret       []byte
	PublicURL    string
	CORSOrigins  []string
	UploadDir    string
	SupabaseURL  string
	SupabaseKey  string
	SupabaseBkt  string
	SchoolTZ     string
	TokenTTLHour int
	FonnteToken  string // token perangkat Fonnte; kosong = WhatsApp otomatis nonaktif
	FrontendURL  string // alamat website (untuk tautan di pesan WhatsApp)
	HostKey      string // kunci rahasia server Host/Developer untuk memantau & mengelola langganan
}

func env(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

func loadConfig() Config {
	c := Config{
		Port:        env("PORT", "8080"),
		PublicURL:   strings.TrimRight(env("PUBLIC_URL", env("APP_URL", "http://localhost:8080")), "/"),
		UploadDir:   env("UPLOAD_DIR", "uploads"),
		SupabaseURL: strings.TrimRight(env("SUPABASE_URL", ""), "/"),
		SupabaseKey: env("SUPABASE_SERVICE_ROLE_KEY", ""),
		SupabaseBkt: env("SUPABASE_BUCKET", "uploads"),
		SchoolTZ:    env("SCHOOL_TIMEZONE", "Asia/Makassar"),
	}

	c.FonnteToken = env("FONNTE_TOKEN", "")
	c.HostKey = env("HOST_MONITOR_KEY", "")
	c.Secret = []byte(env("API_TOKEN_SECRET", env("APP_KEY", "")))
	c.TokenTTLHour, _ = strconv.Atoi(env("TOKEN_TTL_HOURS", "12"))
	if c.TokenTTLHour <= 0 {
		c.TokenTTLHour = 12
	}

	for _, o := range strings.Split(env("CORS_ALLOWED_ORIGINS", "*"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			c.CORSOrigins = append(c.CORSOrigins, strings.TrimRight(o, "/"))
		}
	}

	c.FrontendURL = strings.TrimRight(env("FRONTEND_URL", ""), "/")
	if c.FrontendURL == "" { // cadangan: asal CORS pertama yang bukan "*"
		for _, o := range c.CORSOrigins {
			if o != "*" {
				c.FrontendURL = o
				break
			}
		}
	}

	c.DatabaseURL = env("DATABASE_URL", "")
	if c.DatabaseURL == "" {
		u := url.URL{
			Scheme: "postgres",
			User:   url.UserPassword(env("DB_USERNAME", "postgres"), env("DB_PASSWORD", "")),
			Host:   env("DB_HOST", "127.0.0.1") + ":" + env("DB_PORT", "5432"),
			Path:   "/" + env("DB_DATABASE", "postgres"),
		}
		q := url.Values{}
		q.Set("sslmode", env("DB_SSLMODE", "require"))
		u.RawQuery = q.Encode()
		c.DatabaseURL = u.String()
	}

	// Pooler Supabase (pgbouncer, mode transaction) tidak mendukung prepared statement.
	if !strings.Contains(c.DatabaseURL, "default_query_exec_mode") {
		sep := "?"
		if strings.Contains(c.DatabaseURL, "?") {
			sep = "&"
		}
		c.DatabaseURL += sep + "default_query_exec_mode=simple_protocol"
	}

	return c
}
