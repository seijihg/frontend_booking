import { API_BASE } from "@/api/base";
import { throwIfNotOk } from "@/api/errors";
import { User } from "@/types/user";

// Login request interface
export interface LoginRequest {
  email: string;
  password: string;
}

// Client-side function to login user
export const loginUser = async (payload: LoginRequest) => {
  const response = await fetch(
    API_BASE + "auth/login",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    throw new Error("An unexpected error occurred. Please try again.");
  }

  return response.json();
};

// Update user request interface
export interface UpdateUserRequest {
  first_name?: string;
  last_name?: string;
  phone_number?: string;
}

// Client-side function to update user
export const updateUser = async (
  userId: number,
  data: UpdateUserRequest
): Promise<User> => {
  const res = await fetch(
    `${API_BASE}users/${userId}/`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(data),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to update user: ${text}`);
  }

  return res.json();
};

// Upload (replace) the user's profile photo
export const uploadAvatar = async (
  userId: number,
  file: File
): Promise<User> => {
  const form = new FormData();
  form.append("avatar", file);
  // No Content-Type header: the browser sets the multipart boundary.
  const res = await fetch(`${API_BASE}users/${userId}/avatar/`, {
    method: "PUT",
    body: form,
    credentials: "include",
  });
  await throwIfNotOk(res, "Failed to update your photo");
  return res.json();
};

// Remove the user's profile photo
export const removeAvatar = async (userId: number): Promise<User> => {
  const res = await fetch(`${API_BASE}users/${userId}/avatar/`, {
    method: "DELETE",
    credentials: "include",
  });
  await throwIfNotOk(res, "Failed to update your photo");
  return res.json();
};
