package com.fitnourish.invitation;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
public class InvitationController {
    private final AuthService auth;
    private final InvitationService invitations;

    public InvitationController(AuthService auth, InvitationService invitations) {
        this.auth = auth;
        this.invitations = invitations;
    }

    @PostMapping("/api/coach/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@RequestHeader(value = "Authorization", required = false) String header,
                                      @RequestBody Map<String, Object> body) {
        return invitations.create(auth.requireRole(header, "教练"), body);
    }

    @PostMapping("/api/invitations/accept")
    public Map<String, Object> accept(@RequestHeader(value = "Authorization", required = false) String header,
                                      @RequestBody Map<String, Object> body) {
        return invitations.accept(auth.requireRole(header, "学员"), str(body.get("token")));
    }

    @PostMapping("/api/coach/invitations/{id}/revoke")
    public Map<String, Object> revoke(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String id) {
        return invitations.revoke(auth.requireRole(header, "教练"), id);
    }

    @GetMapping("/api/coach/invitations")
    public Map<String, Object> ofCoach(@RequestHeader(value = "Authorization", required = false) String header) {
        List<Map<String, Object>> list = invitations.ofCoach(auth.requireRole(header, "教练"));
        return Map.of("invitations", list);
    }

    @GetMapping("/api/student/invitations")
    public Map<String, Object> ofStudent(@RequestHeader(value = "Authorization", required = false) String header) {
        List<Map<String, Object>> list = invitations.ofStudent(auth.requireRole(header, "学员"));
        return Map.of("invitations", list);
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
