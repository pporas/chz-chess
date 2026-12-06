package com.chzchess.repository;

import com.chzchess.entity.Game;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GameRepository extends JpaRepository<Game, Long> {
    Optional<Game> findByGameId(String gameId);
    List<Game> findByWhitePlayerIdOrBlackPlayerIdOrderByCreatedAtDesc(Long userId1, Long userId2);
    Page<Game> findByWhitePlayerIdOrBlackPlayerId(Long userId1, Long userId2, Pageable pageable);
    List<Game> findByStatus(String status);
    List<Game> findByChatChannelId(Long chatChannelId);
}