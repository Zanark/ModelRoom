using System;
using System.IO;
using UnityEditor;
using UnityEditor.PackageManager;
using UnityEditor.PackageManager.Requests;
using UnityEngine;
using UnityEngine.Rendering;

namespace ModelRoom.Editor
{
    [InitializeOnLoad]
    public static class ModelRoomUnitySetup
    {
        private const string Package = "com.unity.cloud.gltfast";
        private const string Version = "6.19.0";
        private const string Pending = "ModelRoom.UnitySetup.Pending";
        private static ListRequest listing;
        private static AddRequest adding;

        static ModelRoomUnitySetup()
        {
            if (SessionState.GetBool(Pending, false))
                EditorApplication.delayCall += Begin;
        }

        [MenuItem("Tools/Model Room/Set up Unity 6 URP import")]
        public static void Setup()
        {
            if (listing != null || adding != null)
            {
                Debug.LogWarning("Model Room: package setup is already running.");
                return;
            }
            if (!CheckProject()) return;
            if (!EditorUtility.DisplayDialog("Model Room Unity import",
                "Install Unity glTFast " + Version + " if it is missing, then reimport models in Assets/ModelRoom? "
                + "Installation needs internet. Existing glTFast versions are not replaced. "
                + "Project settings and other packages are not overwritten.", "Set up", "Cancel")) return;
            SessionState.SetBool(Pending, true);
            Begin();
        }

        private static bool CheckProject()
        {
            if (!Application.unityVersion.StartsWith("6000.", StringComparison.Ordinal))
            {
                Debug.LogError("Model Room: this ZIP targets Unity 6. Open it in a Unity 6 URP project.");
                return false;
            }
            var pipeline = GraphicsSettings.currentRenderPipeline;
            if (pipeline == null || pipeline.GetType().FullName
                != "UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset")
            {
                Debug.LogError("Model Room: enable your project's URP pipeline asset first. Setup will not change your rendering settings.");
                return false;
            }
            return true;
        }

        private static void Begin()
        {
            if (listing != null || adding != null) return;
            if (!CheckProject()) { SessionState.SetBool(Pending, false); return; }
            try
            {
                listing = Client.List(true);
                EditorApplication.update += Poll;
            }
            catch (Exception error) { Fail(error.Message); }
        }

        private static void Poll()
        {
            try
            {
                if (listing != null)
                {
                    if (!listing.IsCompleted) return;
                    if (listing.Status != StatusCode.Success) { Fail(listing.Error.message); return; }
                    var packages = listing.Result;
                    listing = null;
                    foreach (var package in packages)
                    {
                        if (package.name != Package) continue;
                        if (!package.version.StartsWith("6.", StringComparison.Ordinal))
                        {
                            Fail("Existing glTFast " + package.version + " is not the supported 6.x importer. Review it in Package Manager; no version was replaced.");
                            return;
                        }
                        Complete();
                        return;
                    }
                    adding = Client.Add(Package + "@" + Version);
                }
                if (adding != null && adding.IsCompleted)
                {
                    if (adding.Status != StatusCode.Success) { Fail(adding.Error.message); return; }
                    adding = null;
                    Complete();
                }
            }
            catch (Exception error) { Fail(error.Message); }
        }

        private static void Fail(string message)
        {
            listing = null;
            adding = null;
            SessionState.SetBool(Pending, false);
            EditorApplication.update -= Poll;
            Debug.LogError("Model Room setup failed: " + message
                + " Resolve the error in Package Manager/Console and retry Tools > Model Room > Set up Unity 6 URP import.");
        }

        private static void Complete()
        {
            SessionState.SetBool(Pending, false);
            EditorApplication.update -= Poll;
            Reimport();
        }

        [MenuItem("Tools/Model Room/Reimport exported models")]
        public static void Reimport()
        {
            const string folder = "Assets/ModelRoom";
            if (!Directory.Exists(folder))
            {
                Debug.LogError("Model Room: copy the ZIP's Assets folder into this project first.");
                return;
            }
            var count = 0;
            foreach (var path in Directory.EnumerateFiles(folder, "*.glb", SearchOption.AllDirectories))
            {
                var assetPath = path.Replace('\\', '/');
                AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate | ImportAssetOptions.ForceSynchronousImport);
                var model = AssetDatabase.LoadAssetAtPath<GameObject>(assetPath);
                if (model == null)
                    throw new InvalidOperationException("Model Room: no imported prefab for " + assetPath
                        + ". Check Console for importer conflicts or disabled glTFast Editor import.");
                count++;
            }
            if (count == 0) { Debug.LogError("Model Room: no exported GLBs were found in " + folder + "."); return; }
            Debug.Log("Model Room: imported " + count + " model(s). Drag the GLB prefab from Assets/ModelRoom into your scene. Inspect materials, clips and blend shapes before building.");
        }
    }
}
