package com.fitnourish.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PrivateMessageRepository extends JpaRepository<PrivateMessage, String> {
    List<PrivateMessage> findByStudentIdAndCoachIdOrderByCreatedAtAsc(String studentId, String coachId);
    List<PrivateMessage> findByStudentIdOrderByCreatedAtAsc(String studentId);
    List<PrivateMessage> findByCoachIdOrderByCreatedAtAsc(String coachId);
}
