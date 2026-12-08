package com.chzchess.auth;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.UnsupportedJwtException;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import io.jsonwebtoken.security.SecurityException;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Date;

@Component
@Slf4j
public class JwtTokenProvider {

    @Value("${jwt.secret}")
    private String secretKey;

    @Value("${jwt.access-token-expiration}")
    private long accessTokenExpiration;

    @Value("${jwt.refresh-token-expiration}")
    private long refreshTokenExpiration;

    private SecretKey key;

    @PostConstruct
    protected void init() {
        byte[] keyBytes;
        try {
            byte[] decoded = Decoders.BASE64.decode(secretKey);
            keyBytes = decoded.length >= 32 ? decoded : sha256(secretKey);
        } catch (RuntimeException e) { // Base64가 아닌 일반 문자열 시크릿
            byte[] raw = secretKey.getBytes(StandardCharsets.UTF_8);
            keyBytes = raw.length >= 32 ? raw : sha256(secretKey);
        }
        this.key = Keys.hmacShaKeyFor(keyBytes);
    }

    private static byte[] sha256(String input) {
        try {
            return MessageDigest.getInstance("SHA-256")
                    .digest(input.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    public String createAccessToken(String username) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + accessTokenExpiration);

        return Jwts.builder()
                .subject(username)
                .claim("type", "access")
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    public String createRefreshToken(String username) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + refreshTokenExpiration);

        return Jwts.builder()
                .subject(username)
                .claim("type", "refresh")
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    public Claims parseAndValidateClaims(String token) {
        try {
            return Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
        } catch (SecurityException | MalformedJwtException e) {
            log.debug("Invalid JWT signature: {}", e.getMessage());
        } catch (ExpiredJwtException e) {
            log.debug("Expired JWT token: {}", e.getMessage());
        } catch (UnsupportedJwtException e) {
            log.debug("Unsupported JWT token: {}", e.getMessage());
        } catch (IllegalArgumentException e) {
            log.debug("Invalid JWT token: {}", e.getMessage());
        }
        return null;
    }

    public boolean validateToken(String token) {
        return parseAndValidateClaims(token) != null;
    }

    public boolean isAccessToken(Claims claims) {
        return claims != null && "access".equals(claims.get("type", String.class));
    }

    public boolean isRefreshToken(Claims claims) {
        return claims != null && "refresh".equals(claims.get("type", String.class));
    }

    public String getUsername(String token) {
        Claims claims = parseAndValidateClaims(token);
        return claims != null ? claims.getSubject() : null;
    }

    public long getAccessTokenExpirationSeconds() {
        return accessTokenExpiration / 1000L;
    }

    public long getRefreshTokenExpirationMs() {
        return refreshTokenExpiration;
    }
}
