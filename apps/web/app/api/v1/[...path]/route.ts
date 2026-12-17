import { route, preflight } from "@/lib/http";
import { dispatch, endpoints } from "@/lib/api";

type Ctx = { params: Promise<{ path: string[] }> };

const handle = (method: string) =>
  route<Ctx>(
    async (req, ctx, { cors }) => dispatch(method, (await ctx.params).path.join("/"), { req, cors }),
    {
      rateLimit: {
        max: 120,
        scope: async (ctx) => {
          const key = `${method} ${(await ctx.params).path.join("/")}`;
          return Object.hasOwn(endpoints, key) ? key : "unknown";
        },
      },
    },
  );

export const GET = handle("GET");
export const POST = handle("POST");
export const OPTIONS = (req: Request) => preflight(req);
