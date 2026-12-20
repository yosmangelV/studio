/**
 * MediaPipe Face Landmarker indices (478-point mesh) used by the domain.
 * "Left" and "right" are as seen in the image, not the person's own sides.
 * Starting values: confirm them against real photos in T-04.
 */
export const FACE_LANDMARK = {
  noseTip: 1,
  foreheadTop: 10,
  chin: 152,
  faceLeft: 234,
  faceRight: 454,
  eyeOuterLeft: 33,
  eyeOuterRight: 263,
  browLeft: 105,
  browRight: 334,
  templeLeft: 54,
  templeRight: 284,
} as const;

export const FACE_LANDMARK_COUNT = 478;

/**
 * Face oval of the MediaPipe mesh, in order around the face, starting at the
 * forehead top. Replaces the face-skin class of the multiclass segmenter.
 */
export const FACE_OVAL: readonly number[] = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
