export interface User {
  id:        string;
  username:  string;
  nickname:  string;
  email:     string;
  role:      "user" | "admin";
  realName:  string;
  gender:    "male" | "female" | "other" | "undisclosed";
  enrollmentYear: number | null;
  identityVerifiedAt: string | null;
  /** API 迁移后不再通过前端传递密码，保留字段以兼容已有代码，值为空字符串 */
  password:  string;
  avatar:    string; // base64 or URL
  grade:     string; // 根据入学年份和当前学年自动计算，不可编辑
  bio:       string;
  createdAt: string;
}

export interface Post {
  id:          string;
  userId:      string;
  username:    string;
  category:    string;
  fileName:    string;
  fileSize:    number;
  submittedAt: string;
  status:      "pending" | "approved" | "rejected";
  reviewedAt:  string | null;
  reviewNote:  string;
}

export interface AuthContextType {
  user:          User | null;
  isLoggedIn:    boolean;
  login:         (email: string, password: string) => Promise<{ success: boolean; message: string }>;
  register:      (data: RegisterData)              => Promise<{ success: boolean; message: string }>;
  logout:        () => void;
  updateProfile: (data: Partial<Pick<User, "username" | "avatar" | "bio">>) => Promise<{ success: boolean; message: string }>;
  getUserPosts:  () => Promise<Post[]>;
  addPost:       (data: { category: string; file: File }, onProgress?: (percent: number) => void) => Promise<Post>;
}

export interface RegisterData {
  username: string;
  nickname: string;
  email:    string;
  password: string;
  realName: string;
  gender: "male" | "female" | "other" | "undisclosed";
  enrollmentYear: number;
  registrationTicket: string;
}
