import { Outlet, createFileRoute } from '@tanstack/react-router'

/** Layout for the Nominee Groups hub and each group workspace. */
export const Route = createFileRoute('/admin/nominees')({
  component: Outlet,
})
