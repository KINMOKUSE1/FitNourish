package com.fitnourish.relationship;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RelationshipRepository extends JpaRepository<CoachingRelationship, String> {
    Optional<CoachingRelationship> findFirstByStudentIdAndStatusOrderByCreatedAtDesc(String studentId, String status);
    Optional<CoachingRelationship> findFirstByCoachIdAndStudentIdAndStatusOrderByCreatedAtDesc(
            String coachId, String studentId, String status);
    List<CoachingRelationship> findByCoachIdAndStatusOrderByCreatedAtAsc(String coachId, String status);
    List<CoachingRelationship> findByCoachIdAndStudentId(String coachId, String studentId);
}
