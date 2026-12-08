package com.chzchess.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "game_records", indexes = {
        @Index(name = "idx_game_records_user_created", columnList = "user_id, createdAt")
})
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GameRecord {

    public enum Side { WHITE, BLACK }

    public enum Winner { STREAMER, VIEWERS, DRAW }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Side streamerColor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Winner winner;

    @Column(nullable = false, length = 30)
    private String reason;

    @Column(columnDefinition = "TEXT")
    private String pgn;

    @Column(nullable = false)
    private Integer moveCount;

    @Column(nullable = false)
    private Integer totalVotes;

    /** 스트리머 대국 시간(분), 예: "3". 예전 기록은 "3+2"(분+피셔 초), 시간 제한이 없던 기록은 null */
    @Column(length = 20)
    private String timeControl;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;
}
