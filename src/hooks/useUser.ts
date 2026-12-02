import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  removeAvatar,
  updateUser,
  UpdateUserRequest,
  uploadAvatar,
} from "@/api/userApiClient";
import { useUserStore } from "@/stores/userStore";

// Query keys for user
export const userKeys = {
  all: ["user"] as const,
  detail: (id: number) => [...userKeys.all, "detail", id] as const,
};

// Hook to update a user
export function useUpdateUser(userId: number) {
  const queryClient = useQueryClient();
  const { setUser, user } = useUserStore();

  return useMutation({
    mutationFn: (data: UpdateUserRequest) => updateUser(userId, data),
    onSuccess: (updatedUser) => {
      // Update the Zustand store with the new user data
      setUser(updatedUser);

      // Also invalidate any queries that might be caching user data
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (error) => {
      console.error("Error updating user:", error);
    },
  });
}

// Hook to upload a profile photo
export function useUploadAvatar(userId: number) {
  const queryClient = useQueryClient();
  const { setUser } = useUserStore();

  return useMutation({
    mutationFn: (file: File) => uploadAvatar(userId, file),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

// Hook to remove the profile photo
export function useRemoveAvatar(userId: number) {
  const queryClient = useQueryClient();
  const { setUser } = useUserStore();

  return useMutation({
    mutationFn: () => removeAvatar(userId),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}
