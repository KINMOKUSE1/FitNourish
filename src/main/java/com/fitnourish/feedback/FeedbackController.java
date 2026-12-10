package com.fitnourish.feedback;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class FeedbackController {
    private final AuthService auth;
    private final FeedbackService feedback;

    public FeedbackController(AuthService auth, FeedbackService feedback) {
        this.auth = auth;
        this.feedback = feedback;
    }

    @PostMapping("/api/student/records/{recordId}/questions")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> ask(@RequestHeader(value = "Authorization", required = false) String header,
                                   @PathVariable String recordId, @RequestBody Map<String, Object> body) {
        return feedback.ask(auth.require(header), recordId, str(body.get("content")));
    }

    @PostMapping("/api/coach/questions/{id}/reply")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> reply(@RequestHeader(value = "Authorization", required = false) String header,
                                     @PathVariable String id, @RequestBody Map<String, Object> body) {
        return feedback.reply(auth.require(header), id, str(body.get("content")));
    }

    @GetMapping("/api/records/{recordId}/feedback")
    public Map<String, Object> thread(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String recordId) {
        return feedback.recordThread(auth.require(header), recordId);
    }

    @GetMapping("/api/student/feedback/history")
    public Map<String, Object> studentHistory(@RequestHeader(value = "Authorization", required = false) String header) {
        return feedback.studentHistory(auth.require(header));
    }

    @GetMapping("/api/coach/students/{studentId}/feedback")
    public Map<String, Object> coachHistory(@RequestHeader(value = "Authorization", required = false) String header,
                                            @PathVariable String studentId) {
        return feedback.coachHistory(auth.require(header), studentId);
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
