package com.chzchess.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;

@Entity
@Table(name = "moves")
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Move {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "game_id", nullable = false)
    private Game game;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "player_id", nullable = false)
    private User player;

    @Column(nullable = false, length = 10)
    private String san; // Standard Algebraic Notation

    @Column(nullable = false, length = 10)
    private String uci; // Universal Chess Interface notation

    @Column(nullable = false)
    private Integer moveNumber;

    @Column(nullable = false)
    private Boolean isWhiteMove;

    @Column(columnDefinition = "TEXT")
    private String fenAfter;

    @Column
    private Integer timeRemainingWhite;

    @Column
    private Integer timeRemainingBlack;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;
}