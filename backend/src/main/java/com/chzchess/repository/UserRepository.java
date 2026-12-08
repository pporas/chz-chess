package com.chzchess.repository;

import com.chzchess.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByChzzkUserId(String chzzkUserId);
    Optional<User> findByNickname(String nickname);
    Optional<User> findByRefreshToken(String refreshToken);

    Page<User> findByChzzkUserIdNot(String excludedId, Pageable pageable);

    Page<User> findByChzzkUserIdNotAndNicknameContainingIgnoreCase(String excludedId, String nickname, Pageable pageable);

    long countByChzzkUserIdNot(String excludedId);

    long countByChzzkUserIdNotAndIsActiveTrue(String excludedId);

    /** 아이디가 prefix로 시작하고 cutoff 이후 로그인/갱신이 없으며 남은 기록도 없는 계정을 지운다. */
    @Modifying
    @Query("delete from User u where u.chzzkUserId like concat(:prefix, '%')"
            + " and coalesce(u.updatedAt, u.createdAt) < :cutoff"
            + " and not exists (select r.id from GameRecord r where r.user = u)")
    int deleteIdleByUserIdPrefix(String prefix, LocalDateTime cutoff);
}
