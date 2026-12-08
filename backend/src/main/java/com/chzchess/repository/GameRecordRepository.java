package com.chzchess.repository;

import com.chzchess.entity.GameRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GameRecordRepository extends JpaRepository<GameRecord, Long> {
    Optional<GameRecord> findByIdAndUserId(Long id, Long userId);

    long countByCreatedAtAfter(java.time.LocalDateTime time);

    @Modifying
    @Query("delete from GameRecord r where r.user.id = :userId")
    int deleteAllByUserId(Long userId);

    /** 아이디가 prefix로 시작하는 계정의, cutoff 이전에 만든 기록을 지운다. */
    @Modifying
    @Query("delete from GameRecord r where r.createdAt < :cutoff"
            + " and r.user.id in (select u.id from User u where u.chzzkUserId like concat(:prefix, '%'))")
    int deleteOldByUserIdPrefix(String prefix, java.time.LocalDateTime cutoff);

    List<GameRecord> findTop30ByUserIdOrderByCreatedAtDesc(Long userId);
}
