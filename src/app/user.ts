export interface User {
  user: any;
  id: number;
  username: string;
  role?: string;
  name?: string;
  token?: string; // login token sent to the API with every request
}
