package com.chzchess.service;

import com.chzchess.entity.User;
import com.chzchess.repository.GameRecordRepository;
import com.chzchess.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;

/**
 * 테스트 로그인(치지직 채널이 없는 dev- 계정) 데이터는 하루만 보관한다.
 * 기록은 만든 지 하루가 지나면, 계정은 하루 동안 쓰지 않고 남은 기록도 없으면 지운다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TestAccountCleanupService {

    private static final Duration RETENTION = Duration.ofDays(1);

    private final GameRecordRepository gameRecordRepository;
    private final UserRepository userRepository;

    @Scheduled(initialDelay = 60_000, fixedDelay = 3_600_000)
    @Transactional
    public void cleanup() {
        LocalDateTime cutoff = LocalDateTime.now().minus(RETENTION);
        int records = gameRecordRepository.deleteOldByUserIdPrefix(User.DEV_USER_PREFIX, cutoff);
        int users = userRepository.deleteIdleByUserIdPrefix(User.DEV_USER_PREFIX, cutoff);
        if (records > 0 || users > 0) {
            log.info("테스트 계정 정리: 기록 {}건, 계정 {}개 삭제", records, users);
        }
    }
}
