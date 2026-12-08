package com.chzchess.admin;

import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** 코드 로그인 남용(관리자 코드 무작위 대입)을 막기 위한 IP별 시도 횟수 제한. */
@Component
public class LoginAttemptLimiter {

    private static final int MAX_ATTEMPTS = 10;
    private static final long WINDOW_MS = 60_000;

    private final Map<String, Deque<Long>> attempts = new ConcurrentHashMap<>();

    /** 시도를 기록하고, 1분 안에 허용 횟수를 넘었으면 false. */
    public boolean tryAcquire(String key) {
        long now = System.currentTimeMillis();
        Deque<Long> history = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (history) {
            while (!history.isEmpty() && now - history.peekFirst() > WINDOW_MS) {
                history.pollFirst();
            }
            if (history.size() >= MAX_ATTEMPTS) {
                return false;
            }
            history.addLast(now);
        }
        if (attempts.size() > 10_000) {
            attempts.entrySet().removeIf(e -> e.getValue().isEmpty());
        }
        return true;
    }
}
