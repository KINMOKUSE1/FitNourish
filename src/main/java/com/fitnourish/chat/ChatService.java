package com.fitnourish.chat;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.relationship.CoachingRelationship;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ChatService {
    private final PrivateMessageRepository messages;
    private final UnreadMarkerRepository markers;
    private final RelationshipService relationships;

    public ChatService(PrivateMessageRepository messages, UnreadMarkerRepository markers,
                       RelationshipService relationships) {
        this.messages = messages;
        this.markers = markers;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> send(Account me, String studentId, String content) {
        if (Roles.ADMIN.equals(me.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人交流");
        }
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) {
            throw new ApiException(400, "VALIDATION", "内容不能为空");
        }
        if (studentId == null || studentId.isBlank()) {
            throw new ApiException(400, "VALIDATION", "学员编号不能为空");
        }
        String coachId;
        if (Roles.STUDENT.equals(me.role)) {
            if (!me.id.equals(studentId)) {
                throw new ApiException(403, "FORBIDDEN", "权限不足");
            }
            CoachingRelationship relation = relationships.activeForStudent(studentId);
            if (relation == null) {
                throw new ApiException(403, "FORBIDDEN", "尚无负责教练，无法发起私聊");
            }
            coachId = relation.coachId;
        } else {
            relationships.requireActiveCoach(me, studentId);
            coachId = me.id;
        }
        PrivateMessage message = new PrivateMessage();
        message.id = Ids.next("MSG");
        message.studentId = studentId;
        message.coachId = coachId;
        message.senderId = me.id;
        message.content = text;
        message.createdAt = LocalDateTime.now();
        messages.save(message);
        return view(message);
    }

    public Map<String, Object> thread(Account me, String studentId) {
        if (Roles.ADMIN.equals(me.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人交流");
        }
        String sid = studentId;
        if (Roles.STUDENT.equals(me.role)) {
            if (sid == null || sid.isBlank()) sid = me.id;
            if (!me.id.equals(sid)) {
                throw new ApiException(403, "FORBIDDEN", "权限不足");
            }
        } else {
            if (sid == null || sid.isBlank()) {
                throw new ApiException(400, "VALIDATION", "学员编号不能为空");
            }
            relationships.requireActiveCoach(me, sid);
        }
        CoachingRelationship relation = relationships.activeForStudent(sid);
        String cid = relation == null ? null : relation.coachId;
        List<PrivateMessage> list = cid == null
                ? List.of()
                : messages.findByStudentIdAndCoachIdOrderByCreatedAtAsc(sid, cid);
        Set<String> readIds = markers.findByAccountId(me.id).stream()
                .filter(m -> m.readAt != null)
                .map(m -> m.messageId)
                .collect(Collectors.toSet());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("studentId", sid);
        body.put("coachId", cid);
        body.put("messages", list.stream().map(ChatService::view).toList());
        body.put("unreadCount", list.stream()
                .filter(m -> !m.senderId.equals(me.id) && !readIds.contains(m.id))
                .count());
        return body;
    }

    public Map<String, Object> unread(Account me) {
        if (Roles.ADMIN.equals(me.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人交流");
        }
        List<PrivateMessage> list = Roles.STUDENT.equals(me.role)
                ? messages.findByStudentIdOrderByCreatedAtAsc(me.id)
                : messages.findByCoachIdOrderByCreatedAtAsc(me.id);
        Set<String> readIds = markers.findByAccountId(me.id).stream()
                .filter(m -> m.readAt != null)
                .map(m -> m.messageId)
                .collect(Collectors.toSet());
        long count = list.stream()
                .filter(m -> !m.senderId.equals(me.id) && !readIds.contains(m.id))
                .count();
        return Map.of("unread", count);
    }

    @Transactional
    public Map<String, Object> markRead(Account me, String studentId) {
        if (Roles.ADMIN.equals(me.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人交流");
        }
        String sid = studentId;
        if (Roles.STUDENT.equals(me.role)) {
            if (sid == null || sid.isBlank()) sid = me.id;
            if (!me.id.equals(sid)) {
                throw new ApiException(403, "FORBIDDEN", "权限不足");
            }
        } else {
            if (sid == null || sid.isBlank()) {
                throw new ApiException(400, "VALIDATION", "学员编号不能为空");
            }
            relationships.requireActiveCoach(me, sid);
        }
        CoachingRelationship relation = relationships.activeForStudent(sid);
        String cid = relation == null ? null : relation.coachId;
        List<PrivateMessage> list = cid == null
                ? List.of()
                : messages.findByStudentIdAndCoachIdOrderByCreatedAtAsc(sid, cid);
        int marked = 0;
        for (PrivateMessage message : list) {
            if (message.senderId.equals(me.id)) continue;
            if (markers.findFirstByAccountIdAndMessageId(me.id, message.id).isPresent()) continue;
            UnreadMarker marker = new UnreadMarker();
            marker.id = Ids.next("UR");
            marker.accountId = me.id;
            marker.messageId = message.id;
            marker.readAt = LocalDateTime.now();
            markers.save(marker);
            marked++;
        }
        long remaining = (Long) unread(me).get("unread");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("marked", marked);
        body.put("unread", remaining);
        return body;
    }

    private static Map<String, Object> view(PrivateMessage message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", message.id);
        body.put("studentId", message.studentId);
        body.put("coachId", message.coachId);
        body.put("senderId", message.senderId);
        body.put("content", message.content);
        body.put("createdAt", message.createdAt);
        return body;
    }
}
