package com.fitnourish.onboarding;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class OnboardingController {
    private final AuthService auth;
    private final OnboardingService onboarding;

    public OnboardingController(AuthService auth, OnboardingService onboarding) {
        this.auth = auth;
        this.onboarding = onboarding;
    }

    @PostMapping("/api/student/onboarding")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> submit(@RequestHeader(value = "Authorization", required = false) String header,
                                      @RequestBody Map<String, Object> body) {
        return onboarding.onboarding(auth.require(header), body);
    }

    @PostMapping("/api/student/measurements")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addMeasurement(@RequestHeader(value = "Authorization", required = false) String header,
                                              @RequestBody Map<String, Object> body) {
        return onboarding.addMeasurement(auth.require(header), body);
    }

    @GetMapping("/api/student/measurements")
    public Map<String, Object> myMeasurements(@RequestHeader(value = "Authorization", required = false) String header) {
        return onboarding.myMeasurements(auth.require(header));
    }

    @PostMapping("/api/student/goals")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addGoal(@RequestHeader(value = "Authorization", required = false) String header,
                                       @RequestBody Map<String, Object> body) {
        return onboarding.addGoal(auth.require(header), body);
    }

    @GetMapping("/api/student/goals")
    public Map<String, Object> myGoals(@RequestHeader(value = "Authorization", required = false) String header) {
        return onboarding.myGoals(auth.require(header));
    }

    @GetMapping("/api/student/onboarding")
    public Map<String, Object> mySummary(@RequestHeader(value = "Authorization", required = false) String header) {
        return onboarding.mySummary(auth.require(header));
    }

    @GetMapping("/api/coach/students/{studentId}/onboarding")
    public Map<String, Object> coachSummary(@RequestHeader(value = "Authorization", required = false) String header,
                                            @PathVariable String studentId) {
        return onboarding.summaryFor(auth.require(header), studentId);
    }

    @GetMapping("/api/coach/students/{studentId}/measurements")
    public Map<String, Object> coachMeasurements(@RequestHeader(value = "Authorization", required = false) String header,
                                                 @PathVariable String studentId) {
        return onboarding.measurementList(auth.require(header), studentId);
    }

    @GetMapping("/api/coach/students/{studentId}/goals")
    public Map<String, Object> coachGoals(@RequestHeader(value = "Authorization", required = false) String header,
                                          @PathVariable String studentId) {
        return onboarding.goalList(auth.require(header), studentId);
    }
}
