package com.fitnourish.feedback;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FeedbackRepository extends JpaRepository<Feedback, String> {
    List<Feedback> findByQuestionIdOrderByCreatedAtAsc(String questionId);
}
