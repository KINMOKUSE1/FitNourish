package com.fitnourish.delivery;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class DeliveryController {
    private final AuthService auth;
    private final DeliveryService delivery;

    public DeliveryController(AuthService auth, DeliveryService delivery) {
        this.auth = auth;
        this.delivery = delivery;
    }

    @PostMapping("/api/coach/students/{studentId}/deliveries")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> deliver(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String studentId, @RequestBody Map<String, Object> body) {
        return delivery.deliver(auth.require(header), studentId, body);
    }

    @PostMapping("/api/coach/deliveries/{id}/adopt-as-manual")
    public Map<String, Object> adoptAsManual(@RequestHeader(value = "Authorization", required = false) String header,
                                             @PathVariable String id, @RequestBody Map<String, Object> body) {
        return delivery.adoptAsManual(auth.require(header), id, body);
    }
}
