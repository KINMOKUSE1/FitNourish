package com.fitnourish.profile;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class ProfileController {
    private final AuthService auth;
    private final ProfileService profiles;

    public ProfileController(AuthService auth, ProfileService profiles) {
        this.auth = auth;
        this.profiles = profiles;
    }

    @PutMapping("/api/profile/me")
    public ResponseEntity<Void> saveMe(@RequestHeader(value = "Authorization", required = false) String header,
                                       @RequestBody Map<String, Object> body) {
        Account me = auth.require(header);
        profiles.saveStudent(me, me.id, body);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/profile/me")
    public Map<String, Object> getMe(@RequestHeader(value = "Authorization", required = false) String header) {
        return profiles.myStudent(auth.require(header));
    }

    @PutMapping("/api/profile/students/{studentId}")
    public ResponseEntity<Void> saveStudent(@RequestHeader(value = "Authorization", required = false) String header,
                                            @PathVariable String studentId,
                                            @RequestBody Map<String, Object> body) {
        profiles.saveStudent(auth.require(header), studentId, body);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/profile/students/{studentId}")
    public Map<String, Object> getStudent(@RequestHeader(value = "Authorization", required = false) String header,
                                          @PathVariable String studentId) {
        return profiles.getStudent(auth.require(header), studentId);
    }

    @GetMapping("/api/coach/profile/me")
    public Map<String, Object> getCoach(@RequestHeader(value = "Authorization", required = false) String header) {
        return profiles.myCoach(auth.require(header));
    }

    @PutMapping("/api/coach/profile")
    public ResponseEntity<Void> saveCoach(@RequestHeader(value = "Authorization", required = false) String header,
                                          @RequestBody Map<String, Object> body) {
        profiles.saveCoach(auth.require(header), body);
        return ResponseEntity.noContent().build();
    }
}
