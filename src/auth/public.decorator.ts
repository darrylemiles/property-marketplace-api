import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// Routes need an access token unless they are marked with this.
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
