import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";

const ambilNonceSsr = createIsomorphicFn().server(async () => {
  const { nonceKeamanan } = await import("./lib/header-keamanan");
  return nonceKeamanan();
});

export const getRouter = async () => {
  const router = createRouter({
    routeTree,
    ssr: { nonce: await ambilNonceSsr() },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
