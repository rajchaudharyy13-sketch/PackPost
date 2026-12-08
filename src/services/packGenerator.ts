import { UploadPack } from '../types/packpost';

export function validateTopicInput(topic: string): string | null {
  const trimmed = topic.trim();
  if (!trimmed) {
    return 'Enter a short topic or context line so PackPost can tailor your hooks and caption.';
  }
  if (trimmed.length < 3) {
    return 'Add a few more words so your hooks are specific to this post.';
  }
  return null;
}

export function formatFullCaptionAndTags(pack: UploadPack): string {
  const parts = [
    pack.captions.shortHook,
    '',
    pack.captions.story,
    pack.captions.questionHook ? `\n${pack.captions.questionHook}` : '',
    (pack.dmCaptionCTA || pack.dmFunnel?.captionCTA)
      ? `\n${pack.dmCaptionCTA || pack.dmFunnel?.captionCTA}`
      : '',
    pack.hashtags.length > 0 ? `\n${pack.hashtags.join(' ')}` : '',
  ];
  return parts.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n').trim();
}
