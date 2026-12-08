package com.chzchess.admin;

import com.chzchess.dto.admin.AdminOverview;
import com.chzchess.dto.admin.AdminUserItem;
import com.chzchess.dto.admin.AdminUserPage;
import com.chzchess.entity.User;
import com.chzchess.repository.GameRecordRepository;
import com.chzchess.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.NoSuchElementException;

@Service
@RequiredArgsConstructor
@Slf4j
public class AdminService {

    private static final int PAGE_SIZE = 20;

    private final UserRepository userRepository;
    private final GameRecordRepository gameRecordRepository;

    @Transactional(readOnly = true)
    public AdminOverview overview() {
        return new AdminOverview(
                userRepository.countByChzzkUserIdNot(User.ADMIN_USER_ID),
                userRepository.countByChzzkUserIdNotAndIsActiveTrue(User.ADMIN_USER_ID),
                gameRecordRepository.count(),
                gameRecordRepository.countByCreatedAtAfter(LocalDate.now().atStartOfDay())
        );
    }

    @Transactional(readOnly = true)
    public AdminUserPage users(String query, int page) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), PAGE_SIZE, Sort.by(Sort.Direction.DESC, "id"));
        Page<User> result = (query == null || query.isBlank())
                ? userRepository.findByChzzkUserIdNot(User.ADMIN_USER_ID, pageable)
                : userRepository.findByChzzkUserIdNotAndNicknameContainingIgnoreCase(User.ADMIN_USER_ID, query.trim(), pageable);
        return new AdminUserPage(
                result.map(AdminUserItem::from).getContent(),
                result.getNumber(),
                result.getTotalPages(),
                result.getTotalElements()
        );
    }

    /** 정지하면 로그인과 기존 토큰 사용이 모두 막힌다. */
    @Transactional
    public AdminUserItem setActive(Long id, boolean active) {
        User user = findManagedUser(id);
        user.setIsActive(active);
        if (!active) {
            user.setRefreshToken(null);
            user.setRefreshTokenExpiry(null);
        }
        log.info("Admin set user {} active={}", id, active);
        return AdminUserItem.from(user);
    }

    @Transactional
    public AdminUserItem resetRecords(Long id) {
        User user = findManagedUser(id);
        gameRecordRepository.deleteAllByUserId(id);
        user.setWins(0);
        user.setLosses(0);
        user.setDraws(0);
        user.setTotalGames(0);
        log.info("Admin reset records of user {}", id);
        return AdminUserItem.from(user);
    }

    @Transactional
    public void delete(Long id) {
        User user = findManagedUser(id);
        gameRecordRepository.deleteAllByUserId(id);
        userRepository.delete(user);
        log.info("Admin deleted user {}", id);
    }

    private User findManagedUser(Long id) {
        User user = userRepository.findById(id).orElseThrow(() -> new NoSuchElementException("사용자를 찾을 수 없어요."));
        if (user.isAdmin()) {
            throw new IllegalArgumentException("관리자 계정은 변경할 수 없어요.");
        }
        return user;
    }
}
