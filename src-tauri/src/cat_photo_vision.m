#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreVideo/CoreVideo.h>
#import <ImageIO/ImageIO.h>
#import <Vision/Vision.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#include <stdint.h>

enum { PhotoSide = 256, PointValues = 3 };

bool kuro_photo_model_available(void) {
    if (@available(macOS 14.0, *)) { return true; }
    return false;
}

int kuro_pick_cat_photo(char *path, size_t capacity) {
    if (@available(macOS 14.0, *)) {
        @autoreleasepool {
            NSOpenPanel *panel = [NSOpenPanel openPanel];
            panel.canChooseDirectories = NO;
            panel.allowsMultipleSelection = NO;
            panel.allowedContentTypes = @[UTTypeJPEG, UTTypePNG, UTTypeWebP, UTTypeHEIC, UTTypeHEIF];
            if ([panel runModal] != NSModalResponseOK) { return 0; }
            const char *file = panel.URL.fileSystemRepresentation;
            if (file == NULL || strlcpy(path, file, capacity) >= capacity) { return -1; }
            return 1;
        }
    }
    return -1;
}

static void writePreview(CGImageRef image, char *preview, size_t capacity) {
    if (capacity == 0) { return; }
    NSMutableData *data = [NSMutableData data];
    CGImageDestinationRef writer = CGImageDestinationCreateWithData((__bridge CFMutableDataRef)data,
                                                                    CFSTR("public.jpeg"), 1, NULL);
    if (writer == NULL) { return; }
    NSDictionary *options = @{(__bridge NSString *)kCGImageDestinationLossyCompressionQuality: @0.55};
    CGImageDestinationAddImage(writer, image, (__bridge CFDictionaryRef)options);
    bool saved = CGImageDestinationFinalize(writer);
    CFRelease(writer);
    if (saved) {
        const char *base64 = [data base64EncodedStringWithOptions:0].UTF8String;
        if (base64 != NULL && strlen(base64) < capacity) { strlcpy(preview, base64, capacity); }
    }
}

static void writePoint(NSArray<VNAnimalBodyPoseObservation *> *poses,
                       VNAnimalBodyPoseObservationJointName name, float *result) API_AVAILABLE(macos(14.0));
static void writePoint(NSArray<VNAnimalBodyPoseObservation *> *poses,
                       VNAnimalBodyPoseObservationJointName name, float *result) {
    VNRecognizedPoint *point = [poses.firstObject recognizedPointForJointName:name error:nil];
    result[0] = (float)point.x;
    result[1] = (float)(1.0 - point.y);
    result[2] = point.confidence;
}

static bool isCat(VNRecognizedObjectObservation *result) {
    for (VNClassificationObservation *label in result.labels) {
        if ([label.identifier isEqualToString:VNAnimalIdentifierCat] && label.confidence >= 0.45) { return true; }
    }
    return false;
}

static void maskBackground(VNInstanceMaskObservation *observation, const float *points,
                           uint8_t *pixels) API_AVAILABLE(macos(14.0));
static void maskBackground(VNInstanceMaskObservation *observation, const float *points, uint8_t *pixels) {
    CVPixelBufferRef mask = observation.instanceMask;
    if (mask == nil || CVPixelBufferGetPixelFormatType(mask) != kCVPixelFormatType_OneComponent8) { return; }
    if (CVPixelBufferLockBaseAddress(mask, kCVPixelBufferLock_ReadOnly) != kCVReturnSuccess) { return; }
    const uint8_t *source = CVPixelBufferGetBaseAddress(mask);
    size_t width = CVPixelBufferGetWidth(mask), height = CVPixelBufferGetHeight(mask);
    size_t stride = CVPixelBufferGetBytesPerRow(mask);
    if (source != NULL && width != 0 && height != 0) {
        // Anchor the chosen instance to the cat's face, not the largest object in the picture.
        unsigned counts[256] = {0};
        int x = (int)((points[0] + points[3]) * 0.5f * width);
        int y = (int)((points[1] + points[4]) * 0.5f * height);
        for (int dy = -5; dy <= 5; ++dy) {
            for (int dx = -5; dx <= 5; ++dx) {
                if (x + dx < 0 || y + dy < 0 || x + dx >= (int)width || y + dy >= (int)height) { continue; }
                ++counts[source[(size_t)(y + dy) * stride + (size_t)(x + dx)]];
            }
        }
        unsigned instance = 0;
        for (unsigned id = 1; id < 256; ++id) {
            if (counts[id] > counts[instance] || (instance == 0 && counts[id] > 0)) { instance = id; }
        }
        if (instance != 0) {
            for (size_t row = 0; row < PhotoSide; ++row) {
                for (size_t col = 0; col < PhotoSide; ++col) {
                    if (source[(row * height / PhotoSide) * stride + col * width / PhotoSide] != instance) {
                        pixels[(row * PhotoSide + col) * 4 + 3] = 0;
                    }
                }
            }
        }
    }
    CVPixelBufferUnlockBaseAddress(mask, kCVPixelBufferLock_ReadOnly);
}

// Rust owns the input and fixed-size output buffers. Return codes are stable across locales.
int kuro_analyze_cat_photo(const uint8_t *bytes, size_t length, uint8_t *pixels, float *points,
                           char *preview, size_t previewCapacity) {
    if (@available(macOS 14.0, *)) {
        @autoreleasepool {
            NSData *data = [NSData dataWithBytesNoCopy:(void *)bytes length:length freeWhenDone:NO];
            CGImageSourceRef source = CGImageSourceCreateWithData((__bridge CFDataRef)data, NULL);
            if (source == NULL) { return 2; }
            NSDictionary *options = @{
                (__bridge NSString *)kCGImageSourceCreateThumbnailFromImageAlways: @YES,
                (__bridge NSString *)kCGImageSourceCreateThumbnailWithTransform: @YES,
                (__bridge NSString *)kCGImageSourceThumbnailMaxPixelSize: @640,
            };
            CGImageRef image = CGImageSourceCreateThumbnailAtIndex(source, 0, (__bridge CFDictionaryRef)options);
            CFRelease(source);
            if (image == NULL) { return 2; }
            VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCGImage:image options:@{}];
            VNRecognizeAnimalsRequest *animals = [[VNRecognizeAnimalsRequest alloc] init];
            VNDetectAnimalBodyPoseRequest *pose = [[VNDetectAnimalBodyPoseRequest alloc] init];
            NSError *error = nil;
            if (![handler performRequests:@[animals, pose] error:&error]) {
                CGImageRelease(image);
                return 5;
            }
            NSUInteger catCount = 0;
            for (VNRecognizedObjectObservation *result in animals.results) { if (isCat(result)) { ++catCount; } }
            if (catCount != 1 || pose.results.count != 1) {
                CGImageRelease(image);
                return catCount == 0 ? 3 : 4;
            }

            NSArray<VNAnimalBodyPoseObservationJointName> *joints = @[
                VNAnimalBodyPoseObservationJointNameLeftEye, VNAnimalBodyPoseObservationJointNameRightEye,
                VNAnimalBodyPoseObservationJointNameNose, VNAnimalBodyPoseObservationJointNameNeck,
                VNAnimalBodyPoseObservationJointNameLeftEarMiddle, VNAnimalBodyPoseObservationJointNameRightEarMiddle,
                VNAnimalBodyPoseObservationJointNameLeftFrontPaw, VNAnimalBodyPoseObservationJointNameRightFrontPaw,
                VNAnimalBodyPoseObservationJointNameTailMiddle, VNAnimalBodyPoseObservationJointNameLeftFrontElbow,
                VNAnimalBodyPoseObservationJointNameRightFrontElbow,
            ];
            for (NSUInteger index = 0; index < joints.count; ++index) {
                writePoint(pose.results, joints[index], points + index * PointValues);
            }
            if (points[2] < 0.3f || points[5] < 0.3f || points[8] < 0.3f) {
                CGImageRelease(image);
                return 4;
            }

            CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
            CGContextRef context = CGBitmapContextCreate(pixels, PhotoSide, PhotoSide, 8, PhotoSide * 4, space,
                                                         kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
            CGColorSpaceRelease(space);
            if (context == NULL) {
                CGImageRelease(image);
                return 5;
            }
            CGContextDrawImage(context, CGRectMake(0, 0, PhotoSide, PhotoSide), image);
            CGContextRelease(context);

            VNGenerateForegroundInstanceMaskRequest *foreground = [[VNGenerateForegroundInstanceMaskRequest alloc] init];
            if ([handler performRequests:@[foreground] error:nil]) {
                maskBackground(foreground.results.firstObject, points, pixels);
            }
            writePreview(image, preview, previewCapacity);
            CGImageRelease(image);
            return 0;
        }
    }
    return 1;
}
