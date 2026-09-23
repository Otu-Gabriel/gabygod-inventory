import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  validateImageBuffer,
  validateImageUpload,
} from "@/lib/file-upload-limits";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_INVENTORY) &&
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_SYSTEM_SETTINGS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    const validation = validateImageUpload(file);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const content = validateImageBuffer(buffer);
    if (!content.ok) {
      return NextResponse.json({ error: content.error }, { status: 400 });
    }
    if (!content.mime) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, WebP, and GIF images are allowed" },
        { status: 400 }
      );
    }

    const base64 = buffer.toString("base64");
    const dataURI = `data:${content.mime};base64,${base64}`;

    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload(
        dataURI,
        {
          folder: "reneset-products",
          public_id: randomUUID(),
          use_filename: false,
          unique_filename: false,
          overwrite: false,
          resource_type: "image",
          transformation: [
            { width: 2000, height: 2000, crop: "limit" },
            { quality: "auto" },
          ],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
    });

    return NextResponse.json({
      url: (result as any).secure_url,
      publicId: (result as any).public_id,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error uploading image:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 }
    );
  }
}
