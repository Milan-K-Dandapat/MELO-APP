import axios from 'axios';
const upload = async (file) => {
 const formData = new FormData();
 formData.append("file", file);
formData.append("upload_preset", "hello-melo-preset"); // ✅ Correct preset name
try {
const response = await axios.post(
"https://api.cloudinary.com/v1_1/dibmd19st/image/upload", // ✅ Correct cloud name
formData
 );
 return response.data.secure_url; // ✅ Use secure_url, not url

} catch (error) {

console.error("Cloudinary error:", error.response?.data || error.message);

 throw new Error("Cloudinary upload failed: " + (error.response?.data?.error?.message || error.message));

}

};
export default upload;