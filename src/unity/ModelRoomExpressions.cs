using System;
using System.Collections.Generic;
using UnityEngine;

namespace ModelRoom
{
    [ExecuteAlways]
    public sealed class ModelRoomExpressions : MonoBehaviour
    {
        [Serializable]
        public sealed class Control
        {
            public string Name;
            [Range(0f, 1f)] public float Weight;
        }

        public Control[] Controls = Array.Empty<Control>();

        private struct Binding
        {
            public SkinnedMeshRenderer Renderer;
            public int Index;
        }

        private Dictionary<string, List<Binding>> bindings;

        private void OnEnable() { bindings = null; }
        private void OnValidate() { bindings = null; }
        private void Reset() { RefreshControls(); }

        [ContextMenu("Refresh expression controls")]
        public void RefreshControls()
        {
            BuildBindings();
            var previous = new Dictionary<string, float>(StringComparer.Ordinal);
            foreach (var control in Controls ?? Array.Empty<Control>())
                if (control != null && !string.IsNullOrEmpty(control.Name))
                    previous[control.Name] = control.Weight;
            var controls = new List<Control>();
            foreach (var entry in bindings)
            {
                var first = entry.Value[0];
                controls.Add(new Control {
                    Name = entry.Key,
                    Weight = previous.TryGetValue(entry.Key, out var weight)
                        ? weight : first.Renderer.GetBlendShapeWeight(first.Index) / 100f
                });
            }
            Controls = controls.ToArray();
        }

        private void BuildBindings()
        {
            bindings = new Dictionary<string, List<Binding>>(StringComparer.Ordinal);
            foreach (var renderer in GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                var mesh = renderer.sharedMesh;
                if (mesh == null) continue;
                for (var index = 0; index < mesh.blendShapeCount; index++)
                {
                    var name = mesh.GetBlendShapeName(index);
                    if (!bindings.TryGetValue(name, out var targets))
                        bindings.Add(name, targets = new List<Binding>());
                    targets.Add(new Binding { Renderer = renderer, Index = index });
                }
            }
        }

        private void LateUpdate()
        {
            if (bindings == null) BuildBindings();
            foreach (var control in Controls ?? Array.Empty<Control>())
            {
                if (control == null || string.IsNullOrEmpty(control.Name)
                    || !bindings.TryGetValue(control.Name, out var targets))
                {
                    Debug.LogError("Model Room: an expression control has no matching blend shape. Refresh expression controls.", this);
                    enabled = false;
                    return;
                }
                if (float.IsNaN(control.Weight) || float.IsInfinity(control.Weight))
                {
                    Debug.LogError("Model Room: expression weights must be finite numbers.", this);
                    enabled = false;
                    return;
                }
                var weight = Mathf.Clamp01(control.Weight) * 100f;
                foreach (var target in targets)
                    if (target.Renderer != null
                        && !Mathf.Approximately(target.Renderer.GetBlendShapeWeight(target.Index), weight))
                        target.Renderer.SetBlendShapeWeight(target.Index, weight);
            }
        }
    }
}
