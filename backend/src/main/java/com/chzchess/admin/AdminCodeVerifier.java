package com.chzchess.admin;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** 관리자 코드는 서버 환경변수(ADMIN_CODE)에만 두고, 화면 코드에는 노출하지 않는다. */
@Component
public class AdminCodeVerifier {

    private static final int MIN_LENGTH = 8;

    private final byte[] code;

    public AdminCodeVerifier(@Value("${admin.code:}") String code) {
        String trimmed = code == null ? "" : code.trim();
        this.code = trimmed.length() >= MIN_LENGTH ? trimmed.getBytes(StandardCharsets.UTF_8) : null;
    }

    public boolean isEnabled() {
        return code != null;
    }

    public boolean matches(String input) {
        if (code == null || input == null) return false;
        return MessageDigest.isEqual(code, input.trim().getBytes(StandardCharsets.UTF_8));
    }
}
