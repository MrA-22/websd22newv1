package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"
)

// Claims = isi token. Format: base64url(payload).base64url(HMAC-SHA256)
type Claims struct {
	Role string `json:"r"`
	ID   int64  `json:"i"`
	Name string `json:"n"`
	Exp  int64  `json:"e"`
}

var b64 = base64.RawURLEncoding

func issueToken(secret []byte, c Claims) string {
	payload, _ := json.Marshal(c)
	body := b64.EncodeToString(payload)
	return body + "." + sign(secret, body)
}

func sign(secret []byte, body string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(body))
	return b64.EncodeToString(mac.Sum(nil))
}

func verifyToken(secret []byte, token string) (*Claims, bool) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 || len(secret) == 0 {
		return nil, false
	}
	if !hmac.Equal([]byte(sign(secret, parts[0])), []byte(parts[1])) {
		return nil, false
	}
	raw, err := b64.DecodeString(parts[0])
	if err != nil {
		return nil, false
	}
	var c Claims
	if err := json.Unmarshal(raw, &c); err != nil || c.Exp < time.Now().Unix() {
		return nil, false
	}
	return &c, true
}
