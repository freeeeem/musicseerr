import { MediaType } from '@server/constants/media';
import { z } from 'zod';

export const watchlistCreate = z.object({
  ratingKey: z.coerce.string().optional(),
  mbid: z.coerce.string().min(1),
  mediaType: z.nativeEnum(MediaType),
  title: z.coerce.string().optional(),
});
