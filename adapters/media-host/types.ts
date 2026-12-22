// Instagram downloads media from a PUBLIC https URL, so every file must be hosted somewhere reachable before publishing.
export type HostedMedia = { url: string; publicId?: string };
export type MediaHost = {
  name: string;
  upload(bytes: Buffer, contentType: string): Promise<HostedMedia>;
  remove?(media: HostedMedia): Promise<void>;
};
