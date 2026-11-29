import { createBrowserRouter, redirect } from 'react-router';
import Community from '../pages/Community';
import Home from '../pages/Home';
import JoinUs from '../pages/JoinUs';
import Admin from '../pages/Admin';
import PostDetail from '../community/posts/PostDetail';
import PostList from '../community/posts/PostList';
import Root from './Root';

export const router = createBrowserRouter([
  {
    path: '/admin',
    Component: Admin,
  },
  {
    path: '/',
    Component: Root,
    children: [
      { index: true, Component: Home },
      { path: 'join-us', Component: JoinUs },
      {
        path: 'community',
        Component: Community,
        children: [
          { index: true, Component: PostList },
          { path: ':slug', Component: PostDetail },
        ],
      },
      { path: 'submit', loader: () => redirect('/community') },
      { path: 'profile', loader: () => redirect('/community') },
    ],
  },
]);
