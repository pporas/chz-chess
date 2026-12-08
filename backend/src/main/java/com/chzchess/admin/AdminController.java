package com.chzchess.admin;

import com.chzchess.dto.admin.AdminOverview;
import com.chzchess.dto.admin.AdminUserItem;
import com.chzchess.dto.admin.AdminUserPage;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** 관리자 전용 API. SecurityConfig에서 ROLE_ADMIN만 접근하도록 막는다. */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/overview")
    public ResponseEntity<AdminOverview> overview() {
        return ResponseEntity.ok(adminService.overview());
    }

    @GetMapping("/users")
    public ResponseEntity<AdminUserPage> users(
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int page) {
        return ResponseEntity.ok(adminService.users(query, page));
    }

    @PatchMapping("/users/{id}/active")
    public ResponseEntity<AdminUserItem> setActive(@PathVariable Long id, @RequestBody Map<String, Boolean> body) {
        return ResponseEntity.ok(adminService.setActive(id, Boolean.TRUE.equals(body.get("active"))));
    }

    @DeleteMapping("/users/{id}/records")
    public ResponseEntity<AdminUserItem> resetRecords(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.resetRecords(id));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        adminService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
