package com.fitnourish.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UnreadMarkerRepository extends JpaRepository<UnreadMarker, String> {
    Optional<UnreadMarker> findFirstByAccountIdAndMessageId(String accountId, String messageId);
    List<UnreadMarker> findByAccountId(String accountId);
}
