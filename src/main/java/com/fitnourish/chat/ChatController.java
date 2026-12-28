package com.fitnourish.chat;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class ChatController {
    private final AuthService auth;
    private final ChatService chat;

    public ChatController(AuthService auth, ChatService chat) {
        this.auth = auth;
        this.chat = chat;
    }

    @PostMapping("/api/chat/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> send(@RequestHeader(value = "Authorization", required = false) String header,
                                    @RequestBody Map<String, Object> body) {
        return chat.send(auth.require(header), str(body.get("studentId")), str(body.get("content")));
    }

    @GetMapping("/api/chat/messages")
    public Map<String, Object> thread(@RequestHeader(value = "Authorization", required = false) String header,
                                      @RequestParam(value = "studentId", required = false) String studentId) {
        return chat.thread(auth.require(header), studentId);
    }

    @GetMapping("/api/chat/unread")
    public Map<String, Object> unread(@RequestHeader(value = "Authorization", required = false) String header) {
        return chat.unread(auth.require(header));
    }

    @PostMapping("/api/chat/read")
    public Map<String, Object> markRead(@RequestHeader(value = "Authorization", required = false) String header,
                                        @RequestBody(required = false) Map<String, Object> body) {
        String studentId = body == null ? null : str(body.get("studentId"));
        return chat.markRead(auth.require(header), studentId);
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
