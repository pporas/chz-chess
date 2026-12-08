package com.chzchess.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_chzzk_user_id", columnList = "chzzkUserId", unique = true)
})
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User implements UserDetails {

    public static final String DEV_USER_PREFIX = "dev-";
    public static final String ADMIN_USER_ID = "admin";
    private static final java.util.regex.Pattern CHANNEL_ID = java.util.regex.Pattern.compile("^[0-9a-f]{32}$");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 100)
    private String chzzkUserId;

    @Column(nullable = false, length = 100)
    private String nickname;

    @Column(length = 500)
    private String profileImageUrl;

    @Builder.Default
    @Column(length = 50)
    private String role = "USER";

    @Builder.Default
    @Column(nullable = false)
    private Boolean isActive = true;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    private LocalDateTime updatedAt;

    @Column(length = 500)
    private String refreshToken;

    @Column
    private LocalDateTime refreshTokenExpiry;

    /** 치지직 로그인 때 받은 토큰(암호화 저장). 스트리머 계정으로 채팅을 보낼 때 쓴다. */
    @Column(length = 2048)
    private String chzzkAccessToken;

    @Column(length = 2048)
    private String chzzkRefreshToken;

    @Column
    private LocalDateTime chzzkTokenExpiry;

    // 레거시 컬럼(NOT NULL) 호환용. 더 이상 사용하지 않는다.
    @Builder.Default
    @Column(nullable = false)
    private Integer rating = 1200;

    @Builder.Default
    @Column(nullable = false)
    private Integer totalGames = 0;

    @Builder.Default
    @Column(nullable = false)
    private Integer wins = 0;

    @Builder.Default
    @Column(nullable = false)
    private Integer losses = 0;

    @Builder.Default
    @Column(nullable = false)
    private Integer draws = 0;

    /** 치지직 로그인/채널 ID 계정은 chzzkUserId가 곧 치지직 채널 ID(32자리 hex)다. */
    public boolean hasChzzkChannel() {
        return chzzkUserId != null && CHANNEL_ID.matcher(chzzkUserId).matches();
    }

    public boolean canSendChzzkChat() {
        return hasChzzkChannel() && chzzkRefreshToken != null;
    }

    public void clearChzzkTokens() {
        chzzkAccessToken = null;
        chzzkRefreshToken = null;
        chzzkTokenExpiry = null;
    }

    public boolean isAdmin() {
        return "ADMIN".equals(role);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        String resolvedRole = (role != null && !role.isBlank()) ? role : "USER";
        return List.of(new SimpleGrantedAuthority("ROLE_" + resolvedRole));
    }

    @Override
    public String getPassword() {
        return "";
    }

    @Override
    public String getUsername() {
        return chzzkUserId;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return Boolean.TRUE.equals(isActive);
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return Boolean.TRUE.equals(isActive);
    }
}
