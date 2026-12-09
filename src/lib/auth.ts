import type { NextAuthOptions } from "next-auth";
import { retryDatabaseRead } from "@/lib/read-retry";
import { prisma } from "@/lib/prisma";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {

  session: {
    strategy: "jwt",
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  providers: [
    CredentialsProvider({
      name: "credentials",

      credentials: {
        email: {
          label: "Email",
          type: "email",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password || credentials.email.length>254 || Buffer.byteLength(credentials.password,'utf8')>256) {
          return null;
        }

        const user = await retryDatabaseRead(() => prisma.user.findUnique({
          where: {
            email: credentials.email.trim(),
          },
        })).catch(() => { throw new Error('SIGN_IN_UNAVAILABLE'); });

        if (!user || !user.password) {
          return null;
        }

        const isCorrectPassword = await bcrypt.compare(
          credentials.password,
          user.password,
        );

        if (!isCorrectPassword) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
      }

      if(trigger==="update"&&typeof token.id==="string"){
        const current=await prisma.user.findUnique({where:{id:token.id},select:{name:true}});
        if(current)token.name=current.name;
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = typeof token.id === 'string' ? token.id : '';
      }

      return session;
    },
  },
};
