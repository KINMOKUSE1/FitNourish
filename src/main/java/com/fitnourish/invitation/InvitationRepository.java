package com.fitnourish.invitation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InvitationRepository extends JpaRepository<Invitation, String> {
    Optional<Invitation> findByTokenHash(String tokenHash);
    Optional<Invitation> findFirstByActiveStudentAndStatus(String activeStudent, String status);
    Optional<Invitation> findFirstByCoachIdAndStudentUsernameAndStatus(String coachId, String studentUsername, String status);
    List<Invitation> findByCoachIdOrderByCreatedAtDesc(String coachId);
    List<Invitation> findByStudentUsernameOrderByCreatedAtDesc(String studentUsername);
}
