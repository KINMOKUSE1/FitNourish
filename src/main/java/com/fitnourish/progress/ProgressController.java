package com.fitnourish.progress;

import com.fitnourish.auth.AuthService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class ProgressController {
    private final AuthService auth;
    private final ProgressService progress;

    public ProgressController(AuthService auth, ProgressService progress) {
        this.auth = auth;
        this.progress = progress;
    }

    @GetMapping("/api/student/progress")
    public Map<String, Object> student(@RequestHeader(value = "Authorization", required = false) String header,
                                       @RequestParam(value = "planId", required = false) String planId,
                                       @RequestParam(value = "studentId", required = false) String studentId) {
        return progress.student(auth.require(header), planId, studentId);
    }

    @GetMapping("/api/coach/students/{studentId}/progress")
    public Map<String, Object> coach(@RequestHeader(value = "Authorization", required = false) String header,
                                     @PathVariable String studentId,
                                     @RequestParam(value = "planId", required = false) String planId) {
        return progress.coach(auth.require(header), studentId, planId);
    }
}
