// app/community/Comments.tsx

import React, { useEffect, useState, useContext } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from "react-native";
import { COLORS } from "../../constants/theme";
import { AuthContext } from "../../context/AuthContext";
import {
  fetchComments,
  createComment,
  deleteComment,
} from "../../services/posts";
import { useLocalSearchParams, useRouter } from "expo-router";

export default function CommentsScreen() {
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const { user } = useContext(AuthContext);
  const router = useRouter();

  const [comments, setComments] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [visible, setVisible] = useState(true);

  const loadComments = async () => {
    try {
      const res = await fetchComments(postId!);
      const data = res.data as any;
      setComments(data?.comments || data?.data || []);
    } catch (err) {
      console.log("Comments load error:", err);
    }
  };

  useEffect(() => {
    loadComments();
  }, [postId]);

  const handleAddComment = async () => {
    if (!input.trim()) return;

    await createComment(postId!, input);
    setInput("");
    loadComments();
  };

  const handleDelete = async (commentId: string) => {
    await deleteComment(commentId, postId);
    loadComments();
  };

  const closeModal = () => {
    // Tell explore to refresh comment counts
    router.replace({ pathname: "/(tabs)/explore", params: { refresh: "1" } });

    setVisible(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.overlay} onPress={closeModal}>
        <Pressable style={styles.modal} onPress={() => {}}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={styles.header}>
              <Text style={styles.title}>Comments</Text>
              <TouchableOpacity onPress={closeModal}>
                <Text style={styles.close}>✕</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={comments}
              keyExtractor={(item) => item._id}
              contentContainerStyle={{ paddingBottom: 80 }}
              renderItem={({ item }) => (
                <View style={styles.commentBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.author}>{item.author?.name || "Member"}</Text>
                    <Text style={styles.content}>{item.content}</Text>
                  </View>

                  {item.author?._id === user?._id && (
                    <TouchableOpacity onPress={() => handleDelete(item._id)}>
                      <Text style={styles.delete}>Delete</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            />

            <View style={styles.inputContainer}>
              <TextInput
                placeholder="Write a comment..."
                placeholderTextColor={COLORS.textMuted}
                value={input}
                onChangeText={setInput}
                style={styles.input}
              />

              <TouchableOpacity onPress={handleAddComment} style={styles.sendBtn}>
                <Text style={styles.sendTxt}>Send</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  modal: {
    backgroundColor: COLORS.surface,
    height: "70%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  title: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "700" },
  close: { color: COLORS.textSecondary, fontSize: 22 },

  commentBox: {
    backgroundColor: COLORS.surfaceRaised,
    padding: 12,
    borderRadius: 10,
    marginBottom: 10,
    flexDirection: "row",
  },
  author: { color: COLORS.primary, fontWeight: "700", marginBottom: 2 },
  content: { color: COLORS.textPrimary },
  delete: { color: COLORS.danger, fontSize: 12, paddingLeft: 10 },

  inputContainer: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceRaised,
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
  },
  input: { flex: 1, color: COLORS.textPrimary, paddingHorizontal: 10 },
  sendBtn: {
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  sendTxt: { color: COLORS.textInverse, fontWeight: "700" },
});
