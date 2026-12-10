package com.fitnourish.profile;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface CoachProfileRepository extends JpaRepository<CoachProfile, String> {
    Optional<CoachProfile> findByCoachId(String coachId);
}
