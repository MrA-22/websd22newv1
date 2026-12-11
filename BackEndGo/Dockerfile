# ---- build ----
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download || true
COPY . .
RUN go mod tidy && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/sd22-api .

# ---- run (image kecil) ----
FROM alpine:3.20
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 app
WORKDIR /app
COPY --from=build /out/sd22-api /app/sd22-api
RUN mkdir -p /app/uploads && chown -R app /app
USER app
ENV PORT=8080 UPLOAD_DIR=/app/uploads
EXPOSE 8080
CMD ["/app/sd22-api"]
