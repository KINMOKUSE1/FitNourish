package com.fitnourish.versioning;

import com.fitnourish.auth.AuthService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class PlanVersionController {
    private final AuthService auth;
    private final PlanVersionService versions;

    public PlanVersionController(AuthService auth, PlanVersionService versions) {
        this.auth = auth;
        this.versions = versions;
    }

    @PostMapping("/api/coach/plans/{id}/withdraw")
    public Map<String, Object> withdrawTraining(@RequestHeader(value = "Authorization", required = false) String header,
                                                @PathVariable String id) {
        return versions.withdrawTraining(auth.require(header), id);
    }

    @PostMapping("/api/coach/nutrition/{id}/withdraw")
    public Map<String, Object> withdrawNutrition(@RequestHeader(value = "Authorization", required = false) String header,
                                                 @PathVariable String id) {
        return versions.withdrawNutrition(auth.require(header), id);
    }

    @PostMapping("/api/coach/plans/{id}/supersede")
    public Map<String, Object> supersedeTraining(@RequestHeader(value = "Authorization", required = false) String header,
                                                 @PathVariable String id, @RequestBody Map<String, Object> body) {
        return versions.supersedeTraining(auth.require(header), id, body);
    }

    @PostMapping("/api/coach/nutrition/{id}/supersede")
    public Map<String, Object> supersedeNutrition(@RequestHeader(value = "Authorization", required = false) String header,
                                                  @PathVariable String id, @RequestBody Map<String, Object> body) {
        return versions.supersedeNutrition(auth.require(header), id, body);
    }

    @GetMapping("/api/coach/students/{studentId}/plan-versions")
    public Map<String, Object> coachVersions(@RequestHeader(value = "Authorization", required = false) String header,
                                             @PathVariable String studentId) {
        return versions.versionsForCoach(auth.require(header), studentId);
    }

    @GetMapping("/api/student/plan-versions")
    public Map<String, Object> studentVersions(@RequestHeader(value = "Authorization", required = false) String header) {
        return versions.versionsForStudent(auth.require(header));
    }
}
