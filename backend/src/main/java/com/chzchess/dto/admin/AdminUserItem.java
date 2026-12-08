package com.chzchess.dto.admin;

import com.chzchess.entity.User;

import java.time.LocalDateTime;

public record AdminUserItem(
        Long id,
        String nickname,
        String chzzkUserId,
        String profileImageUrl,
        String type,
        boolean active,
        int wins,
        int losses,
        int draws,
        LocalDateTime createdAt,
        LocalDateTime lastLoginAt
) {
    public static AdminUserItem from(User user) {
        return new AdminUserItem(
                user.getId(),
                user.getNickname(),
                user.getChzzkUserId(),
                user.getProfileImageUrl(),
                user.hasChzzkChannel() ? "CHZZK" : "TEST",
                user.isEnabled(),
                user.getWins(),
                user.getLosses(),
                user.getDraws(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }
}
